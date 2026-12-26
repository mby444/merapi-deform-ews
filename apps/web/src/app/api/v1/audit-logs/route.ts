import { auditQuerySchema } from "@/lib/contracts";
import { handleRouteError } from "@/lib/http";
import { listAuditLogs } from "@/server/audit";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const query = auditQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    return Response.json(await listAuditLogs(db(), query));
  } catch (error) {
    return handleRouteError(error);
  }
}
