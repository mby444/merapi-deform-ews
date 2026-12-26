export type ReplayMethod = "ML" | "ARGMAX" | "RULE";
export type Regime = "CRISIS_2007_2009" | "REFIT_2007_2010";

export interface ReplayResult {
  threshold: number;
  regimes: {
    regime: Regime;
    metrics: {
      sectorCode: string;
      method: ReplayMethod;
      supportC0: number;
      recallC0: number | null;
      precisionC0: number | null;
      macroF1: number;
      falseAlarms: number;
      falseAlarmsPerYear: number;
    }[];
    leadTime: {
      method: ReplayMethod;
      totalEpisodes: number;
      detected: number;
      warnedAhead: number;
      sameDay: number;
      meanLeadDays: number | null;
      medianLeadDays: number | null;
    }[];
    episodes: {
      sectorCode: string;
      onsetDate: string;
      endDate: string;
      inflationDays: number;
      mlIssuedDate: string | null;
      mlLeadDays: number | null;
      ruleIssuedDate: string | null;
      ruleLeadDays: number | null;
    }[];
  }[];
  chanceBaseline: {
    regime: Regime;
    metric: "Episodes_Detected" | "Episodes_Warned_Ge1d" | "Mean_Lead_Days";
    totalEpisodes: number;
    model: number;
    randomTimingMean: number;
    pValue: number;
  }[];
}
