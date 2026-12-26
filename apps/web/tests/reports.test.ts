import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GET as auditLogs } from "@/app/api/v1/audit-logs/route";
import { POST as predict } from "@/app/api/v1/predict/sector/[sectorCode]/route";
import { GET as exportReport } from "@/app/api/v1/reports/export/route";
import { csvCell } from "@/lib/csv";
import { openApiDocument } from "@/lib/openapi";
import { wilsonInterval } from "@/lib/stats";
import { db } from "@/server/db";
import { jsonRequest } from "./helpers";

const get = (handler: (request: Request) => Promise<Response>, url: string) => handler(new Request(`http://localhost${url}`));

describe("statistik dan CSV", () => {
  it("menghitung interval Wilson dan N/A tanpa sampel", () => {
    const [low, high] = wilsonInterval(0.5, 10) as [number, number];
    expect([low, high].map((v) => v.toFixed(4))).toEqual(["0.2366", "0.7634"]);
    expect(wilsonInterval(null, 0)).toBeNull();
    expect(wilsonInterval(1, 0)).toBeNull();
  });

  it("menetralkan teks berawalan rumus tetapi tidak mengubah angka negatif", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell(-2.5)).toBe("-2.5");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
  });
});

describe("ekspor dan audit (TC-09)", () => {
  it("mengunduh tiga jenis laporan dalam CSV dan JSON", async () => {
    await predict(jsonRequest("/x", "POST", { originDate: "2012-03-10" }), { params: Promise.resolve({ sectorCode: "SEL" }) });
    for (const type of ["predictions", "evaluations", "alerts"]) {
      const csv = await get(exportReport, `/api/v1/reports/export?type=${type}&format=csv`);
      expect(csv.status).toBe(200);
      expect(csv.headers.get("content-disposition")).toContain(`merapideform_${type}.csv`);
      expect((await csv.text()).split("\r\n")[0]).toContain("sectorCode");
      const json = await get(exportReport, `/api/v1/reports/export?type=${type}&format=json`);
      expect(Array.isArray(await json.json())).toBe(true);
    }
  });

  it("evaluasi memuat DEL sebagai N/A dan prediksi memuat versi fitur", async () => {
    const evaluations = await (await get(exportReport, "/x?type=evaluations&format=json")).json();
    expect(evaluations).toHaveLength(9);
    expect(evaluations.find((r: { sectorCode: string }) => r.sectorCode === "DEL")).toEqual({ sectorCode: "DEL", isEvaluable: false });
    const predictions = await (await get(exportReport, "/x?type=predictions&format=json")).json();
    expect(predictions.length).toBeGreaterThan(0);
    expect(predictions[0].featureVersion).toBe("edm-measured-v1");
  });

  it("menolak jenis yang tidak didukung dan mencatat audit ekspor", async () => {
    expect((await get(exportReport, "/x?type=rahasia")).status).toBe(400);
    const body = await (await get(auditLogs, "/x?action=REPORT_EXPORTED&pageSize=5")).json();
    expect(body.total).toBeGreaterThanOrEqual(6);
    expect(body.logs).toHaveLength(5);
    expect((await get(auditLogs, "/x?action=HAPUS")).status).toBe(400);
    expect(await db().auditLog.count()).toBeGreaterThan(body.total);
  });
});

describe("OpenAPI (NFR-05)", () => {
  it("mendokumentasikan setiap route dan metode yang ada", () => {
    const root = path.resolve(import.meta.dirname, "../src/app/api/v1");
    const documented = openApiDocument().paths as Record<string, Record<string, unknown>>;
    const routes = readdirSync(root, { recursive: true, encoding: "utf-8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => file.endsWith("route.ts") && !file.startsWith("openapi.json"));
    expect(routes.length).toBeGreaterThan(8);

    for (const file of routes) {
      const url = `/api/v1/${path.posix.dirname(file).replace(/\[(\w+)\]/g, "{$1}")}`;
      const methods = [...readFileSync(path.join(root, file), "utf-8").matchAll(/function (GET|POST|PATCH|PUT|DELETE)\b/g)];
      for (const [, method] of methods) {
        expect(documented[url]?.[method.toLowerCase()], `${method} ${url}`).toBeDefined();
      }
    }
  });
});
