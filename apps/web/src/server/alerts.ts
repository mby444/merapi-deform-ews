import type { Prisma, PrismaClient } from "@prisma/client";
import type { AlertsQuery } from "@/lib/contracts";
import { toIso } from "@/lib/domain";

export async function listAlerts(db: PrismaClient, query: AlertsQuery) {
  const where: Prisma.AlertEventWhereInput = {
    status: query.status,
    severity: query.severity,
    sector: query.sectorCode ? { code: query.sectorCode } : undefined,
  };
  const [total, alerts] = await Promise.all([
    db.alertEvent.count({ where }),
    db.alertEvent.findMany({
      where,
      include: {
        sector: { select: { code: true } },
        prediction: { select: { originDate: true, targetDate: true, activeReflectorCount: true } },
        hitlReviewLogs: { orderBy: { reviewedAt: "desc" } },
      },
      orderBy: [{ prediction: { targetDate: "desc" } }, { createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  return {
    total,
    page: query.page,
    pageSize: query.pageSize,
    data: alerts.map((alert) => ({
      alertId: alert.id,
      sectorCode: alert.sector.code,
      status: alert.status,
      severity: alert.severity,
      triggerSource: alert.triggerSource,
      currentSlope: alert.currentSlope,
      pInflation: alert.pInflation,
      originDate: toIso(alert.prediction.originDate),
      targetDate: toIso(alert.prediction.targetDate),
      activeReflectorCount: alert.prediction.activeReflectorCount,
      createdAt: alert.createdAt.toISOString(),
      history: alert.hitlReviewLogs.map((log) => ({
        id: log.id,
        fromStatus: log.fromStatus,
        toStatus: log.toStatus,
        reviewerName: log.reviewerName,
        reviewerRole: log.reviewerRole,
        rationale: log.rationale,
        reviewedAt: log.reviewedAt.toISOString(),
      })),
    })),
  };
}
