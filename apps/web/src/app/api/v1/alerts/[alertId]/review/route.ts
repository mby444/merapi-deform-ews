import { reviewSchema } from "@/lib/contracts";
import { AppHttpError, handleRouteError } from "@/lib/http";
import { db } from "@/server/db";
import { reviewAlert } from "@/server/review";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ alertId: string }> }) {
  try {
    const { alertId } = await context.params;
    const parsed = reviewSchema.safeParse(await request.json());
    if (!parsed.success) {
      // BR-04: alasan yang kurang adalah 422, bukan 400.
      const rationale = parsed.error.issues.find((issue) => issue.path[0] === "rationale");
      if (rationale) throw new AppHttpError(422, rationale.message, "RATIONALE_REQUIRED");
      throw parsed.error;
    }
    return Response.json(await reviewAlert(db(), alertId, parsed.data));
  } catch (error) {
    return handleRouteError(error);
  }
}
