import { handleRouteError } from "@/lib/http";
import { db } from "@/server/db";
import { modelRegistry } from "@/server/registry";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await modelRegistry(db()));
  } catch (error) {
    return handleRouteError(error);
  }
}
