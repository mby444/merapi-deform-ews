import { predictSchema } from "@/lib/contracts";
import { isSectorCode } from "@/lib/domain";
import { AppHttpError, handleRouteError } from "@/lib/http";
import { actorFrom } from "@/server/actor";
import { db } from "@/server/db";
import { runPrediction } from "@/server/predict";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ sectorCode: string }> }) {
  try {
    const sector = (await context.params).sectorCode.toUpperCase();
    if (sector === "MRI") throw new AppHttpError(422, "Sektor MRI dikecualikan (BR-01).", "SECTOR_EXCLUDED_MRI");
    if (!isSectorCode(sector)) throw new AppHttpError(422, "Kode sektor tidak dikenal.", "INVALID_SECTOR_CODE");
    const input = predictSchema.parse(await request.json());
    return Response.json(
      await runPrediction(db(), sector, input.originDate, {
        threshold: input.threshold,
        isSimulation: input.isSimulation,
        actor: actorFrom(request, "ANALIS_BPPTKG"),
      }),
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
