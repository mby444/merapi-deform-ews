import { replaySchema } from "@/lib/contracts";
import { handleRouteError } from "@/lib/http";
import type { ReplayResult } from "@/lib/replay";
import { actorFrom } from "@/server/actor";
import { db } from "@/server/db";
import { mlRequest } from "@/server/ml-client";

export const dynamic = "force-dynamic";

/** FR-06: replay hanya membaca; tidak pernah menerbitkan tiket (BR-05). */
export async function POST(request: Request) {
  try {
    const input = replaySchema.parse(await request.json());
    const result = await mlRequest<ReplayResult>("/api/v1/backtest/replay", input, 60_000);
    const actor = actorFrom(request, "PENELITI");
    await db().auditLog.create({
      data: {
        action: "BACKTEST_REPLAYED",
        entityType: "Backtest",
        entityId: input.sectorCode ?? "SEMUA",
        actorName: actor.name,
        actorRole: actor.role,
        payload: { threshold: input.threshold, sectorCode: input.sectorCode ?? null },
      },
    });
    return Response.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
