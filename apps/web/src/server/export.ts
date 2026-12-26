import type { PrismaClient } from "@prisma/client";
import type { CsvValue } from "@/lib/csv";
import { toIso } from "@/lib/domain";
import { modelRegistry } from "./registry";

export interface Report {
  columns: readonly string[];
  rows: Record<string, CsvValue>[];
}

async function predictions(db: PrismaClient): Promise<Report> {
  const records = await db.deformationPrediction.findMany({
    include: { sector: { select: { code: true } }, modelBundle: { select: { regime: true, algorithm: true } } },
    orderBy: [{ targetDate: "asc" }, { sectorId: "asc" }],
  });
  return {
    columns: [
      "predictionId", "sectorCode", "originDate", "targetDate", "featureVersion", "modelBundleId", "regime", "algorithm",
      "currentSlope", "pInflation", "pNormal", "pDeflation", "predictedClass", "thresholdUsed", "isSimulation",
      "ruleTriggered", "mlTriggered", "activeReflectorCount", "clippedSlopeCount",
    ],
    rows: records.map((r) => ({
      predictionId: r.id,
      sectorCode: r.sector.code,
      originDate: toIso(r.originDate),
      targetDate: toIso(r.targetDate),
      featureVersion: r.featureVersion,
      modelBundleId: r.modelBundleId,
      regime: r.modelBundle?.regime ?? null,
      algorithm: r.modelBundle?.algorithm ?? null,
      currentSlope: r.currentSlope,
      pInflation: r.pInflation,
      pNormal: r.pNormal,
      pDeflation: r.pDeflation,
      predictedClass: r.predictedClass,
      thresholdUsed: r.thresholdUsed.toNumber(),
      isSimulation: r.isSimulation,
      ruleTriggered: r.ruleTriggered,
      mlTriggered: r.mlTriggered,
      activeReflectorCount: r.activeReflectorCount,
      clippedSlopeCount: r.clippedSlopeCount,
    })),
  };
}

async function evaluations(db: PrismaClient): Promise<Report> {
  const registry = await modelRegistry(db);
  return {
    columns: [
      "sectorCode", "regime", "trainedUntil", "algorithm", "keptFeatures", "candidateFeatures", "isEvaluable",
      "supportC0", "macroF1", "recallC0", "recallC0Low95", "recallC0High95", "precisionC0", "brierScore", "falseAlarmsPerYear",
    ],
    // Sektor tanpa model tetap muncul sebagai baris N/A (kosong).
    rows: registry.flatMap((sector): Record<string, CsvValue>[] =>
      sector.bundles.length === 0
        ? [{ sectorCode: sector.sectorCode, isEvaluable: false }]
        : sector.bundles.map((b) => ({
            sectorCode: sector.sectorCode,
            regime: b.regime,
            trainedUntil: b.trainedUntil,
            algorithm: b.algorithm,
            keptFeatures: b.keptFeatures,
            candidateFeatures: b.candidateFeatures,
            isEvaluable: b.isEvaluable,
            supportC0: b.supportC0,
            macroF1: b.macroF1,
            recallC0: b.recallC0,
            recallC0Low95: b.recallInterval?.[0] ?? null,
            recallC0High95: b.recallInterval?.[1] ?? null,
            precisionC0: b.precisionC0,
            brierScore: b.brierScore,
            falseAlarmsPerYear: b.falseAlarmsPerYear,
          })),
    ),
  };
}

async function alerts(db: PrismaClient): Promise<Report> {
  const records = await db.alertEvent.findMany({
    include: {
      sector: { select: { code: true } },
      prediction: { select: { originDate: true, targetDate: true } },
      hitlReviewLogs: { orderBy: { reviewedAt: "asc" } },
    },
    orderBy: { createdAt: "asc" },
  });
  return {
    columns: [
      "alertId", "sectorCode", "originDate", "targetDate", "status", "severity", "triggerSource", "currentSlope",
      "pInflation", "thresholdUsed", "createdAt", "reviewedAt", "reviewHistory",
    ],
    rows: records.map((a) => ({
      alertId: a.id,
      sectorCode: a.sector.code,
      originDate: toIso(a.prediction.originDate),
      targetDate: toIso(a.prediction.targetDate),
      status: a.status,
      severity: a.severity,
      triggerSource: a.triggerSource,
      currentSlope: a.currentSlope,
      pInflation: a.pInflation,
      thresholdUsed: a.thresholdUsed.toNumber(),
      createdAt: a.createdAt.toISOString(),
      reviewedAt: a.reviewedAt?.toISOString() ?? null,
      reviewHistory: a.hitlReviewLogs
        .map((l) => `${l.fromStatus}>${l.toStatus} oleh ${l.reviewerName}: ${l.rationale}`)
        .join(" | "),
    })),
  };
}

export const REPORTS = { predictions, evaluations, alerts };
