import { beforeAll, describe, expect, it } from "vitest";
import { GET as listAlerts } from "@/app/api/v1/alerts/route";
import { PATCH as review } from "@/app/api/v1/alerts/[alertId]/review/route";
import { POST as predict } from "@/app/api/v1/predict/sector/[sectorCode]/route";
import { decideTrigger, deriveSeverity } from "@/lib/alerts";
import { serverEnv } from "@/lib/env";
import { db } from "@/server/db";
import { reviewAlert } from "@/server/review";
import { jsonRequest, upload } from "./helpers";
import { POST as ingest } from "@/app/api/v1/datasets/ingest/route";

async function run(sector: string, body: Record<string, unknown>) {
  const response = await predict(jsonRequest("/x", "POST", body), { params: Promise.resolve({ sectorCode: sector }) });
  return { status: response.status, body: await response.json() };
}

async function patch(alertId: string, fromStatus: string, toStatus: string, rationale = "Pemendekan baseline berlanjut pada RS1.") {
  const response = await review(
    jsonRequest("/x", "PATCH", { fromStatus, toStatus, reviewerName: "Analis Uji", rationale }),
    { params: Promise.resolve({ alertId }) },
  );
  return { status: response.status, body: await response.json() };
}

/** Data sintetis 2015 (model refit sah): laju diketahui persis. */
function series(reflector: string, start: string, stepMm: number) {
  return Array.from({ length: 4 }, (_, i) => {
    const day = new Date(`${start}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + i);
    return `${day.toISOString().slice(0, 10)},${reflector},${(4000 + (i * stepMm) / 1000).toFixed(4)}`;
  });
}

beforeAll(async () => {
  const csv = [
    "date,reflector,distance",
    ...series("RS1", "2015-03-01", -5), // laju -5: aturan menyala
    ...series("RS1", "2015-04-01", -1), // laju -1: aturan diam
    ...series("RS1", "2015-05-01", -6),
    ...series("RD1", "2015-03-01", -4), // DEL tanpa model
  ].join("\n");
  const response = await ingest(upload("/api/v1/datasets/ingest", csv));
  expect(response.status).toBe(201);
});

describe("aturan pemicu", () => {
  const env = serverEnv({});

  it("memakai laju sebagai pemicu baku dan P_inf hanya pendukung", () => {
    expect(decideTrigger(-2.01, 0.01, env)).toMatchObject({ fires: true, source: "RULE" });
    expect(decideTrigger(-2.0, 0.99, env)).toMatchObject({ fires: false, mlTriggered: true });
    expect(decideTrigger(-3, 0.5, env).source).toBe("BOTH");
  });

  it("mengikuti ALERT_TRIGGER ml dan either", () => {
    expect(decideTrigger(0, 0.3, serverEnv({ ALERT_TRIGGER: "ml" })).fires).toBe(true);
    expect(decideTrigger(-5, 0.1, serverEnv({ ALERT_TRIGGER: "ml" })).fires).toBe(false);
    expect(decideTrigger(-5, null, serverEnv({ ALERT_TRIGGER: "either" })).fires).toBe(true);
  });

  it("memetakan tingkat keparahan", () => {
    expect([null, 0.44, 0.45, 0.6, 0.75].map(deriveSeverity)).toEqual(["LOW", "LOW", "MEDIUM", "HIGH", "CRITICAL"]);
  });
});

describe("prediksi dan tiket (TC-02, TC-03, TC-04)", () => {
  it("menerbitkan tepat satu tiket saat laju di bawah -2", async () => {
    const first = await run("SEL", { originDate: "2015-03-04" });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ targetDate: "2015-03-05", alertCreated: true, mlStatus: "OK", regime: "REFIT_2007_2010" });
    expect(first.body.currentSlope).toBeCloseTo(-5, 6);
    const p = first.body.probabilities;
    expect(p.pInflation + p.pNormal + p.pDeflation).toBeCloseTo(1, 3);

    const again = await run("SEL", { originDate: "2015-03-04" });
    expect(again.body).toMatchObject({ alertCreated: false, alertId: first.body.alertId });
    expect(await db().alertEvent.count({ where: { predictionId: first.body.predictionId } })).toBe(1);
  });

  it("tidak menerbitkan tiket di atas -2 atau pada simulasi", async () => {
    expect((await run("SEL", { originDate: "2015-04-04" })).body).toMatchObject({ alertCreated: false, alertId: null });
    const simulation = await run("SEL", { originDate: "2015-05-04", isSimulation: true, threshold: 0.1 });
    expect(simulation.body).toMatchObject({ alertCreated: false, alertId: null, thresholdUsed: 0.1 });
    expect(await db().alertEvent.count({ where: { prediction: { isSimulation: true } } })).toBe(0);
  });

  it("menolak ambang selain baku pada mode operasional", async () => {
    expect((await run("SEL", { originDate: "2015-05-04", threshold: 0.5 })).status).toBe(422);
  });

  it("DEL memicu tiket dari aturan tanpa probabilitas", async () => {
    const result = await run("DEL", { originDate: "2015-03-04" });
    expect(result.body).toMatchObject({ mlStatus: "NO_MODEL", probabilities: null, alertCreated: true, severity: "LOW" });
    const alert = await db().alertEvent.findUniqueOrThrow({ where: { id: result.body.alertId } });
    expect([alert.triggerSource, alert.pInflation]).toEqual(["RULE", null]);
  });

  it("tidak menyimpan apa pun bila data tidak cukup", async () => {
    const result = await run("BAB", { originDate: "2015-03-04" });
    expect(result.body).toMatchObject({ dataStatus: "DATA_TIDAK_CUKUP", predictionId: null, alertId: null });
  });

  it("BR-02: pengukuran setelah tanggal data tidak mengubah hasil", async () => {
    const before = await run("SEL", { originDate: "2015-04-04", isSimulation: true });
    await ingest(upload("/x", "date,reflector,distance\n2015-04-05,RS1,3999.0\n2015-04-05,RS2,3999.0"));
    const after = await run("SEL", { originDate: "2015-04-04", isSimulation: true });
    expect(after.body.currentSlope).toBe(before.body.currentSlope);
    expect(after.body.probabilities).toEqual(before.body.probabilities);
  });

  it("menolak MRI dan sektor tak dikenal", async () => {
    expect((await run("MRI", { originDate: "2015-03-04" })).status).toBe(422);
    expect((await run("ABC", { originDate: "2015-03-04" })).status).toBe(422);
    expect((await run("SEL", { originDate: "2015-02-30" })).status).toBe(400);
  });
});

describe("verifikasi analis (TC-05, TC-06, TC-10)", () => {
  let alertId = "";
  beforeAll(async () => {
    alertId = (await run("SEL", { originDate: "2015-05-04" })).body.alertId;
    expect(alertId).toBeTruthy();
  });
  const status = async () => (await db().alertEvent.findUniqueOrThrow({ where: { id: alertId } })).status;

  it("menolak lompatan status dan alasan pendek", async () => {
    expect((await patch(alertId, "GENERATED", "CONFIRMED")).status).toBe(409);
    expect((await patch(alertId, "GENERATED", "UNDER_REVIEW", "Batal")).status).toBe(422);
    expect((await patch("tidak-ada", "GENERATED", "UNDER_REVIEW")).status).toBe(404);
    expect(await status()).toBe("GENERATED");
  });

  it("TC-10: kegagalan menulis audit membatalkan seluruh transaksi", async () => {
    const failing = db().$extends({
      query: { auditLog: { create: () => Promise.reject(new Error("audit gagal (disengaja)")) } },
    });
    await expect(
      reviewAlert(failing as unknown as ReturnType<typeof db>, alertId, {
        fromStatus: "GENERATED", toStatus: "UNDER_REVIEW", reviewerName: "Analis Uji",
        reviewerRole: "ANALIS_BPPTKG", rationale: "Pemendekan baseline berlanjut.",
      }),
    ).rejects.toThrow(/disengaja/);
    expect(await status()).toBe("GENERATED");
    expect(await db().hitlReviewLog.count({ where: { alertEventId: alertId } })).toBe(0);
  });

  it("hanya satu dari dua review serentak yang berhasil", async () => {
    const results = await Promise.all([
      patch(alertId, "GENERATED", "UNDER_REVIEW"),
      patch(alertId, "GENERATED", "UNDER_REVIEW"),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db().hitlReviewLog.count({ where: { alertEventId: alertId } })).toBe(1);
  });

  it("mendukung tolak, eskalasi ulang, konfirmasi, dan arsip dengan jejak lengkap", async () => {
    for (const [from, to] of [
      ["UNDER_REVIEW", "DISMISSED"], ["DISMISSED", "UNDER_REVIEW"],
      ["UNDER_REVIEW", "CONFIRMED"], ["CONFIRMED", "ARCHIVED"],
    ]) {
      expect((await patch(alertId, from, to)).status).toBe(200);
    }
    expect((await patch(alertId, "ARCHIVED", "UNDER_REVIEW")).status).toBe(409);
    expect(await db().auditLog.count({ where: { action: "ALERT_REVIEWED", entityId: alertId } })).toBe(5);

    const response = await listAlerts(new Request("http://localhost/api/v1/alerts?sectorCode=SEL&status=ARCHIVED"));
    const body = await response.json();
    expect(body.total).toBe(1);
    expect(body.data[0].history).toHaveLength(5);
  });
});
