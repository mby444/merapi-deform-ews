import { Prisma, type PrismaClient } from "@prisma/client";
import { decideTrigger, deriveSeverity } from "@/lib/alerts";
import { addDays, SECTOR_REFLECTORS, toDate, toIso, type SectorCode } from "@/lib/domain";
import { serverEnv } from "@/lib/env";
import { AppHttpError } from "@/lib/http";
import type { Actor } from "./actor";
import { mlRequest, type MlPrediction } from "./ml-client";

const WINDOW_DAYS = 7;

/** BR-02: hanya pengukuran t-6 s.d. t yang pernah dibaca; hari tanpa pengukuran tetap kosong. */
export async function loadWindow(db: PrismaClient, sector: SectorCode, originDate: string) {
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(originDate, i - (WINDOW_DAYS - 1)));
  const observations = await db.edmObservation.findMany({
    where: {
      reflector: { sector: { code: sector } },
      observedDate: { gte: toDate(days[0]), lte: toDate(originDate) },
    },
    select: { observedDate: true, distanceM: true, reflector: { select: { code: true } } },
  });
  const byKey = new Map(observations.map((o) => [`${o.reflector.code}|${toIso(o.observedDate)}`, o.distanceM]));
  return SECTOR_REFLECTORS[sector].map((reflectorCode) => ({
    reflectorCode,
    distancesM: days.map((day) => byKey.get(`${reflectorCode}|${day}`) ?? null),
  }));
}

/** Menilai satu sektor tanpa menulis apa pun. */
export async function assessSector(db: PrismaClient, sector: SectorCode, originDate: string, threshold?: number) {
  const env = serverEnv();
  const prediction = await mlRequest<MlPrediction>(`/api/v1/predict/sector/${sector}`, {
    originDate,
    reflectors: await loadWindow(db, sector, originDate),
    threshold: threshold ?? env.DEFAULT_ALERT_THRESHOLD,
  });
  const trigger = prediction.currentSlope === null
    ? null
    : decideTrigger(prediction.currentSlope, prediction.probabilities?.pInflation ?? null, env);
  return { ...prediction, trigger };
}

export interface RunOptions {
  readonly threshold?: number;
  readonly isSimulation: boolean;
  readonly actor: Actor;
}

export async function runPrediction(db: PrismaClient, sector: SectorCode, originDate: string, options: RunOptions) {
  const env = serverEnv();
  const threshold = options.threshold ?? env.DEFAULT_ALERT_THRESHOLD;
  if (!options.isSimulation && threshold !== env.DEFAULT_ALERT_THRESHOLD) {
    throw new AppHttpError(
      422,
      `Ambang operasional tetap ${env.DEFAULT_ALERT_THRESHOLD}; ambang lain hanya untuk simulasi (BR-05).`,
      "THRESHOLD_NOT_OPERATIONAL",
    );
  }

  const assessment = await assessSector(db, sector, originDate, threshold);
  const { trigger, probabilities, currentSlope } = assessment;
  if (trigger === null || currentSlope === null) {
    return { ...assessment, predictionId: null, alertId: null, alertCreated: false, severity: null };
  }

  const save = () =>
    db.$transaction(async (tx) => {
      const record = await tx.sector.findUniqueOrThrow({ where: { code: sector }, select: { id: true } });
      const bundle = assessment.regime
        ? await tx.modelBundle.findUnique({
            where: { sectorId_regime: { sectorId: record.id, regime: assessment.regime } },
            select: { id: true },
          })
        : null;
      const key = {
        sectorId: record.id,
        targetDate: toDate(assessment.targetDate),
        thresholdUsed: new Prisma.Decimal(threshold.toFixed(2)),
        isSimulation: options.isSimulation,
      };
      const values = {
        modelBundleId: bundle?.id ?? null,
        originDate: toDate(originDate),
        currentSlope,
        predictedClass: assessment.predictedClass,
        pInflation: probabilities?.pInflation ?? null,
        pNormal: probabilities?.pNormal ?? null,
        pDeflation: probabilities?.pDeflation ?? null,
        ruleTriggered: trigger.ruleTriggered,
        mlTriggered: trigger.mlTriggered,
        activeReflectorCount: assessment.activeReflectorCount,
        clippedSlopeCount: assessment.clippedSlopeCount,
        featureVersion: assessment.featureVersion,
      };
      const prediction = await tx.deformationPrediction.upsert({
        where: { sectorId_targetDate_thresholdUsed_isSimulation: key },
        create: { ...key, ...values },
        update: values,
        include: { alertEvent: { select: { id: true, severity: true } } },
      });

      // BR-05: simulasi tidak pernah menerbitkan tiket.
      let alert = prediction.alertEvent;
      let alertCreated = false;
      if (!options.isSimulation && trigger.fires && !alert) {
        alert = await tx.alertEvent.create({
          data: {
            sectorId: record.id,
            predictionId: prediction.id,
            severity: deriveSeverity(probabilities?.pInflation ?? null),
            triggerSource: trigger.source,
            currentSlope,
            pInflation: probabilities?.pInflation ?? null,
            thresholdUsed: key.thresholdUsed,
          },
          select: { id: true, severity: true },
        });
        alertCreated = true;
      }

      await tx.auditLog.create({
        data: {
          action: "PREDICTION_EXECUTED",
          entityType: "DeformationPrediction",
          entityId: prediction.id,
          actorName: options.actor.name,
          actorRole: options.actor.role,
          payload: {
            sectorCode: sector,
            originDate,
            targetDate: assessment.targetDate,
            currentSlope,
            pInflation: probabilities?.pInflation ?? null,
            thresholdUsed: threshold,
            isSimulation: options.isSimulation,
            alertCreated,
          },
        },
      });
      return {
        predictionId: prediction.id,
        alertId: alert?.id ?? null,
        alertCreated,
        severity: alert?.severity ?? null,
      };
    });

  // Dua permintaan serentak untuk tanggal yang sama: yang kalah mengulang dan menemukan rekaman pemenang.
  const saved = await save().catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return save();
    throw error;
  });
  return { ...assessment, ...saved };
}
