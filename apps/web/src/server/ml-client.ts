import { serverEnv } from "@/lib/env";
import { AppHttpError } from "@/lib/http";

export interface MlPrediction {
  sectorCode: string;
  originDate: string;
  targetDate: string;
  dataStatus: "OK" | "DATA_TIDAK_CUKUP";
  mlStatus: "OK" | "NO_MODEL" | "OUT_OF_REGIME" | "NO_DATA";
  currentSlope: number | null;
  activeReflectorCount: number;
  clippedSlopeCount: number;
  reflectorSlopes: { reflectorCode: string; measurements: number; slopeMmPerDay: number | null }[];
  regime: "CRISIS_2007_2009" | "REFIT_2007_2010" | null;
  algorithm: string | null;
  probabilities: { pInflation: number; pNormal: number; pDeflation: number } | null;
  predictedClass: "INFLATION" | "NORMAL" | "DEFLATION" | null;
  thresholdUsed: number;
  featureVersion: string;
}

export async function mlRequest<T>(path: string, body?: unknown, timeoutMs = 30_000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${serverEnv().ML_API_URL}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new AppHttpError(503, "Layanan ML API tidak dapat dijangkau.", "ML_API_UNAVAILABLE");
  }
  if (!res.ok) {
    const payload = (await res.json().catch(() => null)) as { detail?: unknown } | null;
    const detail = typeof payload?.detail === "string" ? payload.detail : `ML API mengembalikan HTTP ${res.status}.`;
    throw new AppHttpError(res.status === 422 ? 422 : 502, detail, "ML_API_ERROR");
  }
  return (await res.json()) as T;
}
