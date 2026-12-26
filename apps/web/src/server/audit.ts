import type { PrismaClient } from "@prisma/client";
import type { z } from "zod";
import type { auditQuerySchema } from "@/lib/contracts";

export async function listAuditLogs(db: PrismaClient, query: z.infer<typeof auditQuerySchema>) {
  const where = { action: query.action };
  const [total, logs] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  return { total, page: query.page, pageSize: query.pageSize, logs };
}
