import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  let ml = "DOWN";
  try {
    const res = await fetch(`${serverEnv().ML_API_URL}/api/v1/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2_500),
    });
    if (res.ok) ml = "HEALTHY";
  } catch {
    // tetap DOWN
  }
  const healthy = ml === "HEALTHY";
  return NextResponse.json({ status: healthy ? "HEALTHY" : "DEGRADED", ml }, { status: healthy ? 200 : 503 });
}
