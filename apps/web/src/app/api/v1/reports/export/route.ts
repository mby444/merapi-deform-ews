import { exportSchema } from "@/lib/contracts";
import { toCsv } from "@/lib/csv";
import { handleRouteError } from "@/lib/http";
import { actorFrom } from "@/server/actor";
import { db } from "@/server/db";
import { REPORTS } from "@/server/export";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { type, format } = exportSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const report = await REPORTS[type](db());
    const actor = actorFrom(request, "PENELITI");
    await db().auditLog.create({
      data: {
        action: "REPORT_EXPORTED",
        entityType: "Report",
        entityId: type,
        actorName: actor.name,
        actorRole: actor.role,
        payload: { type, format, rows: report.rows.length },
      },
    });
    const body = format === "csv" ? toCsv(report.columns, report.rows) : JSON.stringify(report.rows, null, 2);
    return new Response(body, {
      headers: {
        "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="merapideform_${type}.${format}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
