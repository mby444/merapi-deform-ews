import { isIsoDate, toDate } from "./domain";

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const formatDate = (iso: string) => dateFormat.format(toDate(iso));

export const formatNumber = (value: number, digits = 2) =>
  value.toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace("-", "−");

export const formatPercent = (value: number) => `${formatNumber(value * 100, 1)}%`;

/** Tanggal data replay dari query string; tanggal tidak sah diabaikan. */
export function replayDate(value: string | string[] | undefined, fallback: string): string {
  return typeof value === "string" && isIsoDate(value) ? value : fallback;
}

export function slopeClass(slope: number, limit = 2): "Inflasi" | "Normal" | "Deflasi" {
  if (slope < -limit) return "Inflasi";
  return slope > limit ? "Deflasi" : "Normal";
}

export const STATUS_LABELS: Record<string, string> = {
  GENERATED: "Baru",
  UNDER_REVIEW: "Sedang ditinjau",
  CONFIRMED: "Dikonfirmasi",
  DISMISSED: "Ditolak",
  ARCHIVED: "Diarsipkan",
};

export const SEVERITY_LABELS: Record<string, string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  CRITICAL: "Kritis",
};

export const TRIGGER_LABELS: Record<string, string> = {
  RULE: "Aturan laju",
  ML: "Model ML",
  BOTH: "Aturan laju dan model ML",
};
