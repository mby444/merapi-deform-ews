import type { PrismaClient } from "@prisma/client";
import { SECTOR_CODES, toIso } from "@/lib/domain";
import { wilsonInterval } from "@/lib/stats";

/** FR-07: satu baris per sektor dan rezim; sektor tanpa model tetap disebut. */
export async function modelRegistry(db: PrismaClient) {
  const sectors = await db.sector.findMany({
    include: { modelBundles: { orderBy: { regime: "asc" } } },
    orderBy: { code: "asc" },
  });
  return SECTOR_CODES.map((code) => {
    const sector = sectors.find((s) => s.code === code);
    return {
      sectorCode: code,
      trainSamples: sector?.trainSamples ?? 0,
      valSamples: sector?.valSamples ?? 0,
      testSamples: sector?.testSamples ?? 0,
      bundles: (sector?.modelBundles ?? []).map((b) => ({
        regime: b.regime,
        algorithm: b.algorithm,
        hyperparameters: b.hyperparameters as Record<string, string | number>,
        keptFeatures: b.keptFeatures,
        candidateFeatures: b.candidateFeatures,
        supportC0: b.supportC0,
        macroF1: b.macroF1,
        recallC0: b.recallC0,
        recallInterval: wilsonInterval(b.recallC0, b.supportC0),
        isEvaluable: b.isEvaluable,
        precisionC0: b.precisionC0,
        brierScore: b.brierScore,
        falseAlarmsPerYear: b.falseAlarmsPerYear,
        isActive: b.isActive,
        trainedUntil: toIso(b.trainedUntil),
        artifactChecksum: b.artifactChecksum,
      })),
    };
  });
}
