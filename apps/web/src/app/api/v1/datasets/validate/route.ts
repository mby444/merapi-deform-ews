import { handleRouteError } from "@/lib/http";
import { actorFrom } from "@/server/actor";
import { db } from "@/server/db";
import { analyzeUpload, readUpload, summarize } from "@/server/ingest";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const actor = actorFrom(request, "ADMIN_LAB_SE");
    const analysis = await analyzeUpload(db(), await readUpload(request));
    const report = summarize(analysis);
    await db().auditLog.create({
      data: {
        action: "DATASET_VALIDATED",
        entityType: "IngestionBatch",
        entityId: analysis.fileHashSha256,
        actorName: actor.name,
        actorRole: actor.role,
        payload: { fileName: report.fileName, totalRows: report.totalRows, validRows: report.validRows },
      },
    });
    return Response.json(report);
  } catch (error) {
    return handleRouteError(error);
  }
}
