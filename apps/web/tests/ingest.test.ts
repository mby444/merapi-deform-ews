import { describe, expect, it } from "vitest";
import { POST as ingest } from "@/app/api/v1/datasets/ingest/route";
import { POST as validate } from "@/app/api/v1/datasets/validate/route";
import { db } from "@/server/db";
import { upload } from "./helpers";

const csv = [
  "date,reflector,distance",
  "2014-02-01,RS1,4100.000",
  "2014-02-02,RS1,4101.500",
  "2014-02-02,RS2,4200.000",
  "2014-02-02,RM2,3000.000",
  "2014-02-03,RS1,99",
].join("\n");

describe("seed", () => {
  it("memuat 5 sektor, 19 reflektor, dan 8 paket model tanpa DEL", async () => {
    expect(await db().sector.count()).toBe(5);
    expect(await db().reflector.count()).toBe(19);
    expect(await db().modelBundle.count()).toBe(8);
    expect(await db().modelBundle.count({ where: { sector: { code: "DEL" } } })).toBe(0);
    expect(await db().edmObservation.count()).toBeGreaterThan(9_000);
  });
});

describe("unggah CSV", () => {
  it("validasi tidak menulis pengukuran", async () => {
    const before = await db().edmObservation.count();
    const response = await validate(upload("/api/v1/datasets/validate", csv));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ totalRows: 5, validRows: 3, newRows: 3, rejectedMriCount: 1, invalidCount: 1 });
    expect(body.warnings).toContainEqual(expect.stringMatching(/RS1 2014-02-02: lompatan 1\.500 m/));
    // Lompatan juga dibandingkan dengan riwayat di database (data asli sekitar 4.800 m).
    expect(body.warnings).toContainEqual(expect.stringMatching(/RS1 2014-02-01: lompatan -/));
    expect(await db().edmObservation.count()).toBe(before);
  });

  it("menyimpan baris valid sekali saja dan mencatat audit", async () => {
    const first = await ingest(upload("/api/v1/datasets/ingest", csv, "uji.csv", { "x-actor-name": "Admin%20Uji" }));
    expect(first.status).toBe(201);
    const body = await first.json();
    expect(body).toMatchObject({ processedRows: 3, rejectedMriCount: 1, status: "COMPLETED" });

    const audit = await db().auditLog.findFirstOrThrow({ where: { entityId: body.batchId } });
    expect(audit.actorName).toBe("Admin Uji");

    const again = await (await ingest(upload("/api/v1/datasets/ingest", csv))).json();
    expect(again).toMatchObject({ processedRows: 0, duplicateCount: 3 });
  });

  it("menolak header salah, berkas bukan CSV, dan berkas tanpa baris valid", async () => {
    expect((await validate(upload("/api/v1/datasets/validate", "a,b\n1,2"))).status).toBe(400);
    const notCsv = new FormData();
    notCsv.append("file", new File(["x"], "data.xlsx", { type: "application/octet-stream" }));
    const request = new Request("http://localhost/x", { method: "POST", body: notCsv });
    expect((await ingest(request)).status).toBe(415);
    expect((await ingest(upload("/x", "date,reflector,distance\n2014-02-01,RM1,3000"))).status).toBe(422);
    expect((await ingest(upload("/x", "a".repeat(11 * 1024 * 1024)))).status).toBe(413);
  });

  it("BR-06: audit_logs menolak perubahan dan penghapusan", async () => {
    await expect(db().auditLog.deleteMany()).rejects.toThrow(/append-only/);
    await expect(db().auditLog.updateMany({ data: { actorName: "x" } })).rejects.toThrow(/append-only/);
  });
});
