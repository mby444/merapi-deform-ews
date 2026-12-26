import type { PrismaClient } from "@prisma/client";
import { ALLOWED_TRANSITIONS } from "@/lib/alerts";
import type { ReviewInput } from "@/lib/contracts";
import { toIso } from "@/lib/domain";
import { AppHttpError } from "@/lib/http";

const conflict = (message: string, code: string) => new AppHttpError(409, message, code);

/** NFR-04: status tiket, riwayat review, dan audit ditulis dalam satu transaksi. */
export async function reviewAlert(db: PrismaClient, alertId: string, input: ReviewInput) {
  if (!ALLOWED_TRANSITIONS[input.fromStatus].includes(input.toStatus)) {
    throw conflict(`Transisi ${input.fromStatus} -> ${input.toStatus} tidak diizinkan (BR-04).`, "INVALID_STATUS_TRANSITION");
  }
  const now = new Date();

  return db.$transaction(async (tx) => {
    const alert = await tx.alertEvent.findUnique({
      where: { id: alertId },
      include: { sector: { select: { code: true } }, prediction: { select: { targetDate: true } } },
    });
    if (!alert) throw new AppHttpError(404, "Tiket peringatan tidak ditemukan.", "ALERT_NOT_FOUND");

    // Pembaruan bersyarat: hanya satu dari dua analis serentak yang berhasil.
    const updated = await tx.alertEvent.updateMany({
      where: { id: alertId, status: input.fromStatus },
      data: { status: input.toStatus, reviewedAt: now },
    });
    if (updated.count === 0) {
      throw conflict("Status tiket sudah berubah. Muat ulang halaman sebelum meninjau.", "STATUS_CONFLICT");
    }

    const log = await tx.hitlReviewLog.create({
      data: {
        alertEventId: alertId,
        fromStatus: input.fromStatus,
        toStatus: input.toStatus,
        reviewerName: input.reviewerName,
        reviewerRole: input.reviewerRole,
        rationale: input.rationale,
        reviewedAt: now,
      },
    });
    await tx.auditLog.create({
      data: {
        action: "ALERT_REVIEWED",
        entityType: "AlertEvent",
        entityId: alertId,
        actorName: input.reviewerName,
        actorRole: input.reviewerRole,
        payload: {
          sectorCode: alert.sector.code,
          targetDate: toIso(alert.prediction.targetDate),
          fromStatus: input.fromStatus,
          toStatus: input.toStatus,
          rationale: input.rationale,
          reviewLogId: log.id,
        },
      },
    });
    return { alertId, status: input.toStatus, reviewLogId: log.id, updatedAt: now.toISOString() };
  });
}
