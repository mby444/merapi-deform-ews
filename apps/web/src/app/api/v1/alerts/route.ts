import { alertsQuerySchema } from "@/lib/contracts";
import { handleRouteError } from "@/lib/http";
import { listAlerts } from "@/server/alerts";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const query = alertsQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    return Response.json(await listAlerts(db(), query));
  } catch (error) {
    return handleRouteError(error);
  }
}
