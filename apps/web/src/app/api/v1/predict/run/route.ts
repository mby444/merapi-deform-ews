import { runSchema } from "@/lib/contracts";
import { SECTOR_CODES } from "@/lib/domain";
import { handleRouteError } from "@/lib/http";
import { actorFrom } from "@/server/actor";
import { db } from "@/server/db";
import { runPrediction } from "@/server/predict";

export const dynamic = "force-dynamic";

/** Prediksi operasional seluruh sektor untuk satu tanggal data. */
export async function POST(request: Request) {
  try {
    const { originDate } = runSchema.parse(await request.json());
    const actor = actorFrom(request, "ANALIS_BPPTKG");
    const results = [];
    for (const sector of SECTOR_CODES) {
      results.push(await runPrediction(db(), sector, originDate, { isSimulation: false, actor }));
    }
    return Response.json({ originDate, results });
  } catch (error) {
    return handleRouteError(error);
  }
}
