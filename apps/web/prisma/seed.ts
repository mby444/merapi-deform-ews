/** Mengisi data master, registri model, dan pengukuran 2007–2013 dari bundel artefak. Aman diulang. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { SECTOR_CODES, SECTOR_INFO, SECTOR_REFLECTORS, toDate } from "../src/lib/domain";

interface RegimeMetrics {
  trainedUntil: string;
  supportC0: number;
  macroF1: number | null;
  recallC0: number | null;
  precisionC0: number | null;
  brierC0: number | null;
  falseAlarmsPerYear: number | null;
}

interface Manifest {
  sectors: Record<string, { reflectors: string[]; measuredValues: number; samples: { train: number; val: number; test: number } }>;
  models: Record<string, {
    file: string;
    algorithm: string;
    hyperparameters: Record<string, string | number>;
    candidateFeatures: number;
    keptFeatures: Record<string, number>;
    regimes: Record<string, RegimeMetrics>;
  }>;
  files: Record<string, string>;
}

const prisma = new PrismaClient();
const artifactDir = process.env.ARTIFACT_DIR ?? path.resolve(process.cwd(), "../../artifacts");

function readArtifact(manifest: Manifest, relative: string): string {
  const bytes = readFileSync(path.join(artifactDir, relative));
  if (createHash("sha256").update(bytes).digest("hex") !== manifest.files[relative]) {
    throw new Error(`SHA-256 tidak cocok: ${relative}`);
  }
  return bytes.toString("utf-8");
}

async function main() {
  const manifest = JSON.parse(readFileSync(path.join(artifactDir, "manifest.json"), "utf-8")) as Manifest;
  const datasets = SECTOR_CODES.map((code) => {
    const lines = readArtifact(manifest, `data/dataset_${code}.csv`).split(/\r?\n/).filter(Boolean);
    const header = lines[0].split(",");
    return { code, header, rows: lines.slice(1).map((line) => line.split(",")) };
  });

  const reflectorIds = new Map<string, string>();
  for (const { code, rows } of datasets) {
    const info = manifest.sectors[code];
    if (info.reflectors.join() !== SECTOR_REFLECTORS[code].join()) {
      throw new Error(`Daftar reflektor ${code} di manifest berbeda dari aplikasi.`);
    }
    const model = manifest.models[code];
    const years = rows.filter((r) => r.slice(1).some(Boolean)).map((r) => r[0].slice(0, 4)).sort();
    const data = {
      name: SECTOR_INFO[code].name,
      flankOrientation: SECTOR_INFO[code].flank,
      activeSpan: `${years[0]}–${years[years.length - 1]}`,
      rawRecords: info.measuredValues,
      trainSamples: info.samples.train,
      valSamples: info.samples.val,
      testSamples: info.samples.test,
      candidateFeatures: model?.candidateFeatures ?? 0,
      keptFeatures: model?.keptFeatures.REFIT_2007_2010 ?? 0,
      prunedFeatures: model ? model.candidateFeatures - model.keptFeatures.REFIT_2007_2010 : 0,
    };
    const sector = await prisma.sector.upsert({ where: { code }, create: { code, ...data }, update: data });

    for (const reflector of info.reflectors) {
      const saved = await prisma.reflector.upsert({
        where: { code: reflector },
        create: { code: reflector, sectorId: sector.id, label: `Reflektor ${SECTOR_INFO[code].name} ${reflector}` },
        update: {},
      });
      reflectorIds.set(reflector, saved.id);
    }

    for (const [regime, metrics] of Object.entries(model?.regimes ?? {})) {
      const bundle = {
        algorithm: model.algorithm,
        artifactPath: model.file,
        artifactChecksum: manifest.files[model.file],
        hyperparameters: model.hyperparameters,
        candidateFeatures: model.candidateFeatures,
        keptFeatures: model.keptFeatures[regime],
        prunedFeatures: model.candidateFeatures - model.keptFeatures[regime],
        supportC0: metrics.supportC0,
        macroF1: metrics.macroF1,
        recallC0: metrics.recallC0,
        precisionC0: metrics.precisionC0,
        brierScore: metrics.brierC0,
        falseAlarmsPerYear: metrics.falseAlarmsPerYear,
        isEvaluable: metrics.supportC0 > 0,
        isActive: regime === "REFIT_2007_2010",
        trainedUntil: toDate(metrics.trainedUntil),
      };
      await prisma.modelBundle.upsert({
        where: { sectorId_regime: { sectorId: sector.id, regime } },
        create: { sectorId: sector.id, regime, ...bundle },
        update: bundle,
      });
    }
  }

  const hash = createHash("sha256")
    .update(SECTOR_CODES.map((c) => manifest.files[`data/dataset_${c}.csv`]).join())
    .digest("hex");
  if (await prisma.ingestionBatch.findFirst({ where: { fileHashSha256: hash } })) {
    console.log("Seed: pengukuran sudah ada, dilewati.");
    return;
  }

  const observations = datasets.flatMap(({ header, rows }) =>
    rows.flatMap((cells) =>
      header.slice(1).flatMap((column, i) => {
        const value = cells[i + 1];
        const reflectorId = reflectorIds.get(column.replace("_JARAK", ""));
        return value && reflectorId
          ? [{ reflectorId, observedDate: toDate(cells[0].slice(0, 10)), distanceM: Number(value) }]
          : [];
      }),
    ),
  );

  await prisma.$transaction(async (tx) => {
    const batch = await tx.ingestionBatch.create({
      data: { batchName: "seed:pipeline-dataset", fileHashSha256: hash, totalRows: observations.length },
    });
    const inserted = await tx.edmObservation.createMany({
      data: observations.map((o) => ({ ...o, batchId: batch.id })),
      skipDuplicates: true,
    });
    await tx.ingestionBatch.update({ where: { id: batch.id }, data: { processedRows: inserted.count } });
    await tx.auditLog.create({
      data: {
        action: "DATASET_INGESTED",
        entityType: "IngestionBatch",
        entityId: batch.id,
        actorName: "SISTEM",
        actorRole: "SISTEM",
        payload: { batchName: batch.batchName, processedRows: inserted.count },
      },
    });
    console.log(`Seed: ${inserted.count} pengukuran disimpan.`);
  }, { timeout: 120_000 });
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
