import type { ServerEnv } from "./env";

export const ALERT_STATUSES = ["GENERATED", "UNDER_REVIEW", "CONFIRMED", "DISMISSED", "ARCHIVED"] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export const ALERT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export type TriggerSource = "RULE" | "ML" | "BOTH";

/** Siklus hidup tiket (BR-04). DISMISSED boleh dieskalasi ulang. */
export const ALLOWED_TRANSITIONS: Readonly<Record<AlertStatus, readonly AlertStatus[]>> = {
  GENERATED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["CONFIRMED", "DISMISSED"],
  CONFIRMED: ["ARCHIVED"],
  DISMISSED: ["ARCHIVED", "UNDER_REVIEW"],
  ARCHIVED: [],
};

export function deriveSeverity(pInflation: number | null): AlertSeverity {
  if (pInflation === null) return "LOW";
  if (pInflation >= 0.75) return "CRITICAL";
  if (pInflation >= 0.6) return "HIGH";
  if (pInflation >= 0.45) return "MEDIUM";
  return "LOW";
}

export interface TriggerDecision {
  readonly ruleTriggered: boolean;
  readonly mlTriggered: boolean;
  readonly fires: boolean;
  /** Sinyal mana yang menyala; dipakai pada tiket. */
  readonly source: TriggerSource;
}

/** Aturan laju adalah pemicu baku; P_inf hanya memicu bila ALERT_TRIGGER = ml atau either. */
export function decideTrigger(
  currentSlope: number,
  pInflation: number | null,
  env: Pick<ServerEnv, "ALERT_TRIGGER" | "SLOPE_ALERT_MM_PER_DAY" | "DEFAULT_ALERT_THRESHOLD">,
): TriggerDecision {
  const ruleTriggered = currentSlope < env.SLOPE_ALERT_MM_PER_DAY;
  const mlTriggered = pInflation !== null && pInflation >= env.DEFAULT_ALERT_THRESHOLD;
  const fires =
    env.ALERT_TRIGGER === "rule" ? ruleTriggered
    : env.ALERT_TRIGGER === "ml" ? mlTriggered
    : ruleTriggered || mlTriggered;
  const source = ruleTriggered && mlTriggered ? "BOTH" : ruleTriggered ? "RULE" : "ML";
  return { ruleTriggered, mlTriggered, fires, source };
}
