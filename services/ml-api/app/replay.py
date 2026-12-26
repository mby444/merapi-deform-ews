"""Replay evaluasi out-of-sample (FR-06) dengan fungsi yang sama dengan skrip 05 (edm_eval)."""

import importlib
import math

import numpy as np
import pandas as pd

from app.predictor import PredictorRegistry

# Label rezim sama dengan laporan pipeline.
REGIME_LABELS = {
    "CRISIS_2007_2009": "2010 Crisis Back-Test (OOS 2007–2009 Model)",
    "REFIT_2007_2010": "2011–2013 Held-Out Test (2007–2010 Refit)",
}
CHANCE_REGIMES = {"2010 Crisis Back-Test": "CRISIS_2007_2009", "2011-2013 Held-Out Test": "REFIT_2007_2010"}
ONE_DAY = pd.Timedelta(days=1)


def _number(value):
    return None if value is None or (isinstance(value, float) and math.isnan(value)) else value


class ReplayEngine:
    def __init__(self, registry: PredictorRegistry) -> None:
        self.registry = registry
        self.eval = importlib.import_module("edm_eval")
        self._cache: dict[tuple[str, str], tuple] = {}
        self._tables: dict[str, pd.DataFrame] = {}

    def _features(self, sector: str) -> pd.DataFrame:
        if sector not in self._tables:
            path = self.registry.bundle.directory / "data" / f"dataset_{sector}.csv"
            daily = pd.read_csv(path, parse_dates=["TANGGAL"])
            self._tables[sector] = self.registry.edm.build_sector_features(daily)
        return self._tables[sector]

    def warm_up(self) -> None:
        """NFR-01: artefak tidak berubah, jadi masukan replay dihitung sekali saat layanan mulai."""
        for sector in self.registry.predictors:
            for regime in REGIME_LABELS:
                self._inputs(sector, regime)

    def _inputs(self, sector: str, regime: str):
        """(tanggal target, label, laju hari data, probabilitas) satu sektor & rezim."""
        key = (sector, regime)
        if key not in self._cache:
            root = self.registry.bundle.directory
            labels = pd.read_csv(root / "data" / "evaluation_labels.csv", parse_dates=["targetDate"])
            rows = labels[(labels["sector"] == sector) & (labels["regime"] == regime)]
            features = self._features(sector).loc[rows["targetDate"] - ONE_DAY]
            proba = self.registry.predictors[sector].predict_proba(features, regime)
            self._cache[key] = (
                rows["targetDate"].reset_index(drop=True),
                rows["yTrue"].to_numpy(),
                features["SECTOR_MEAN_SLOPE"].to_numpy(),
                proba,
            )
        return self._cache[key]

    def _regime(self, regime: str, sectors: list[str], threshold: float) -> dict:
        ev = self.eval
        metrics, episodes = [], []
        for sector in sectors:
            dates, y_true, slopes, proba = self._inputs(sector, regime)
            predictions = {
                "ML": ev.threshold_labels(proba, threshold),
                "ARGMAX": ev.threshold_labels(proba, ev.DEFAULT_ARGMAX_THRESHOLD),
                "RULE": ev.rule_labels(slopes),
            }
            for method, y_hat in predictions.items():
                m = ev.classification_metrics(y_true, y_hat)
                metrics.append({
                    "sectorCode": sector,
                    "method": method,
                    "supportC0": m["support_c0"],
                    "recallC0": m["recall_c0"],
                    "precisionC0": m["precision_c0"],
                    "macroF1": m["macro_f1"],
                    "falseAlarms": m["false_alarms"],
                    "falseAlarmsPerYear": m["false_alarms_per_year"],
                })
            frame = pd.DataFrame({
                "TANGGAL": dates, "Y_TRUE": y_true, "CURRENT_SLOPE": slopes,
                "PRED_P030": predictions["ML"], "PRED_P050": predictions["ARGMAX"],
            })
            for episode in ev.compute_episode_lead_times(frame):
                episodes.append({**episode, "Sector": sector, "Evaluation_Regime": REGIME_LABELS[regime]})

        return {
            "regime": regime,
            "metrics": metrics,
            "leadTime": self._lead_time(pd.DataFrame(episodes), threshold),
            "episodes": [self._episode(e) for e in episodes],
        }

    def _lead_time(self, episodes: pd.DataFrame, threshold: float) -> list[dict]:
        summary = self.eval.summarize_lead_times_by_regime(episodes, threshold)
        rows = []
        for method, (_, row) in zip(("ML", "ARGMAX", "RULE"), summary.iterrows()):
            rows.append({
                "method": method,
                "totalEpisodes": int(row["Total_Episodes"]),
                "detected": int(row["Detected_By_Onset_N"].split("/")[0]),
                "warnedAhead": int(row["Advance_Warning_Ge1d_N"].split("/")[0]),
                "sameDay": int(row["Same_Day_0d_N"]),
                "meanLeadDays": _number(row["Mean_Lead_Days"]),
                "medianLeadDays": _number(row["Median_Lead_Days"]),
                "sdLeadDays": _number(row["SD_Lead_Days"]),
                "meanGainVsRuleDays": _number(row["Mean_Gain_vs_Rule_Days"]),
                "earlierThanRule": None if row["Earlier_Than_Rule"] == "-" else int(row["Earlier_Than_Rule"].split("/")[0]),
            })
        return rows

    def _episode(self, episode: dict) -> dict:
        """Tanggal disajikan sebagai hari fisik (onset/akhir) dan hari data saat alarm terbit."""
        def shift(value: str) -> str | None:
            return None if value == "Missed" else str((pd.Timestamp(value) - ONE_DAY).date())

        def lead(value) -> int | None:
            return None if np.isnan(value) else int(value)

        return {
            "sectorCode": episode["Sector"],
            "onsetDate": episode["Forecast_Onset_Date_t"],
            "endDate": shift(episode["Physical_End_Date"]),
            "inflationDays": int(episode["Inflation_Days_In_Episode"]),
            "mlIssuedDate": shift(episode["Alert_Date_P030"]),
            "mlLeadDays": lead(episode["Lead_Days_P030"]),
            "ruleIssuedDate": shift(episode["Alert_Date_RuleSlope"]),
            "ruleLeadDays": lead(episode["Lead_Days_RuleSlope"]),
        }

    def chance_baseline(self) -> list[dict]:
        """Uji pembanding waktu acak (dihitung pipeline pada ambang 0,30)."""
        table = pd.read_csv(self.registry.bundle.directory / "reports" / "EWS_CHANCE_BASELINE.csv")
        return [
            {
                "regime": CHANCE_REGIMES[row["Evaluation_Regime"]],
                "metric": row["Metric"],
                "totalEpisodes": int(row["Total_Episodes"]),
                "model": float(row["Model"]),
                "randomTimingMean": float(row["Random_Timing_Mean"]),
                "pValue": float(row["P_Value"]),
            }
            for _, row in table.iterrows()
        ]

    def replay(self, threshold: float, sector: str | None = None) -> dict:
        sectors = [sector] if sector else sorted(self.registry.predictors)
        return {
            "threshold": threshold,
            "regimes": [self._regime(regime, sectors, threshold) for regime in REGIME_LABELS],
            "chanceBaseline": self.chance_baseline(),
        }
