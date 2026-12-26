import { serverEnv } from "@/lib/env";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

async function check(probe: () => Promise<unknown>): Promise<"HEALTHY" | "DOWN"> {
  try {
    await probe();
    return "HEALTHY";
  } catch {
    return "DOWN";
  }
}

export async function GET() {
  const [ml, database] = await Promise.all([
    check(async () => {
      const res = await fetch(`${serverEnv().ML_API_URL}/api/v1/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2_500),
      });
      if (!res.ok) throw new Error(String(res.status));
    }),
    check(() => db().$queryRaw`SELECT 1`),
  ]);
  const healthy = ml === "HEALTHY" && database === "HEALTHY";
  return Response.json({ status: healthy ? "HEALTHY" : "DEGRADED", ml, database }, { status: healthy ? 200 : 503 });
}
