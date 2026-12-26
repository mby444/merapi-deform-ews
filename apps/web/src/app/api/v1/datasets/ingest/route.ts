import { handleRouteError } from "@/lib/http";
import { actorFrom } from "@/server/actor";
import { db } from "@/server/db";
import { analyzeUpload, persistUpload, readUpload } from "@/server/ingest";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const actor = actorFrom(request, "ADMIN_LAB_SE");
    const analysis = await analyzeUpload(db(), await readUpload(request));
    return Response.json(await persistUpload(db(), analysis, actor), { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
