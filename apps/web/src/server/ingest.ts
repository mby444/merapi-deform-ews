import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { parseEdmCsv, type ParsedEdmBatch } from "@/lib/csv-ingest";
import { MAX_JUMP_M, toDate, toIso } from "@/lib/domain";
import { AppHttpError } from "@/lib/http";
import type { Actor } from "./actor";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface UploadAnalysis {
  readonly fileName: string;
  readonly fileHashSha256: string;
  readonly parsed: ParsedEdmBatch;
  readonly existingCount: number;
  readonly warnings: readonly string[];
}

export async function readUpload(request: Request): Promise<File> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) {
    throw new AppHttpError(413, "Ukuran berkas melebihi 10 MB.", "FILE_TOO_LARGE");
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new AppHttpError(400, "Permintaan harus berupa multipart/form-data.", "INVALID_FORM");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppHttpError(400, 'Field "file" wajib diisi.', "MISSING_FILE");
  if (file.size > MAX_UPLOAD_BYTES) throw new AppHttpError(413, "Ukuran berkas melebihi 10 MB.", "FILE_TOO_LARGE");
  if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
    throw new AppHttpError(415, "Hanya berkas CSV yang diizinkan.", "UNSUPPORTED_MEDIA");
  }
  return file;
}

/** Validasi tanpa menulis: hitung baris yang sudah ada dan lompatan jarak yang mencurigakan. */
export async function analyzeUpload(db: PrismaClient, file: File): Promise<UploadAnalysis> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const parsed = parseEdmCsv(bytes.toString("utf-8"));
  if (parsed.headerError) throw new AppHttpError(400, parsed.headerError, "INVALID_HEADER");

  const codes = [...new Set(parsed.rows.map((r) => r.reflectorCode))];
  const reflectors = await db.reflector.findMany({ where: { code: { in: codes } }, select: { id: true, code: true } });
  const warnings: string[] = [];
  let existingCount = 0;

  for (const reflector of reflectors) {
    const rows = parsed.rows
      .filter((r) => r.reflectorCode === reflector.code)
      .sort((a, b) => a.observedDate.localeCompare(b.observedDate));
    const stored = await db.edmObservation.findMany({
      where: { reflectorId: reflector.id, observedDate: { lte: toDate(rows[rows.length - 1].observedDate) } },
      select: { observedDate: true, distanceM: true },
      orderBy: { observedDate: "asc" },
    });
    const series = new Map(stored.map((o) => [toIso(o.observedDate), o.distanceM]));
    existingCount += rows.filter((r) => series.has(r.observedDate)).length;
    const fresh = rows.filter((r) => !series.has(r.observedDate));
    for (const row of fresh) series.set(row.observedDate, row.distanceM);

    const freshDates = new Set(fresh.map((r) => r.observedDate));
    let previous: number | null = null;
    for (const [date, distance] of [...series].sort(([a], [b]) => a.localeCompare(b))) {
      if (previous !== null && freshDates.has(date) && Math.abs(distance - previous) > MAX_JUMP_M) {
        warnings.push(`${reflector.code} ${date}: lompatan ${(distance - previous).toFixed(3)} m dari pengukuran sebelumnya.`);
      }
      previous = distance;
    }
  }

  return {
    fileName: file.name.slice(0, 255),
    fileHashSha256: createHash("sha256").update(bytes).digest("hex"),
    parsed,
    existingCount,
    warnings: warnings.slice(0, 20),
  };
}

export function summarize(analysis: UploadAnalysis) {
  const { parsed } = analysis;
  return {
    fileName: analysis.fileName,
    fileHashSha256: analysis.fileHashSha256,
    totalRows: parsed.totalRows,
    validRows: parsed.rows.length,
    newRows: parsed.rows.length - analysis.existingCount,
    rejectedMriCount: parsed.rejectedMriCount,
    invalidCount: parsed.invalidCount,
    duplicateCount: parsed.duplicateCount + analysis.existingCount,
    clippedCount: parsed.clippedCount,
    errors: parsed.errors,
    warnings: analysis.warnings,
    isValid: parsed.rows.length - analysis.existingCount > 0,
  };
}

export async function persistUpload(db: PrismaClient, analysis: UploadAnalysis, actor: Actor) {
  const report = summarize(analysis);
  if (report.validRows === 0) {
    throw new AppHttpError(422, `Tidak ada baris valid. ${analysis.parsed.errors[0] ?? ""}`.trim(), "NO_VALID_ROWS");
  }

  return db.$transaction(
    async (tx) => {
      const reflectors = await tx.reflector.findMany({ select: { id: true, code: true } });
      const idByCode = new Map(reflectors.map((r) => [r.code, r.id]));
      const batch = await tx.ingestionBatch.create({
        data: {
          batchName: analysis.fileName,
          fileHashSha256: analysis.fileHashSha256,
          totalRows: report.totalRows,
          rejectedMriCount: report.rejectedMriCount,
          invalidCount: report.invalidCount,
          duplicateCount: report.duplicateCount,
          clippedCount: report.clippedCount,
        },
      });
      // Pengukuran yang sudah ada tidak pernah ditimpa (imutabilitas rekaman).
      const inserted = await tx.edmObservation.createMany({
        data: analysis.parsed.rows.map((row) => ({
          reflectorId: idByCode.get(row.reflectorCode) as string,
          batchId: batch.id,
          observedDate: toDate(row.observedDate),
          distanceM: row.distanceM,
          rateMmDay: row.rateMmDay,
          wasClipped: row.wasClipped,
        })),
        skipDuplicates: true,
      });
      await tx.ingestionBatch.update({ where: { id: batch.id }, data: { processedRows: inserted.count } });
      await tx.auditLog.create({
        data: {
          action: "DATASET_INGESTED",
          entityType: "IngestionBatch",
          entityId: batch.id,
          actorName: actor.name,
          actorRole: actor.role,
          payload: {
            batchName: analysis.fileName,
            fileHashSha256: analysis.fileHashSha256,
            processedRows: inserted.count,
            rejectedMriCount: report.rejectedMriCount,
            invalidCount: report.invalidCount,
            clippedCount: report.clippedCount,
          },
        },
      });
      return {
        batchId: batch.id,
        status: "COMPLETED" as const,
        processedRows: inserted.count,
        rejectedMriCount: report.rejectedMriCount,
        clippedCount: report.clippedCount,
        invalidCount: report.invalidCount,
        duplicateCount: report.duplicateCount,
        warnings: analysis.warnings,
      };
    },
    { timeout: 60_000 },
  );
}
