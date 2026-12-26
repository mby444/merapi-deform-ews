"""Strategy Pattern per sektor. Rantai transformasi sama dengan skrip 05 pipeline."""

import importlib
from datetime import date, timedelta

import numpy as np
import pandas as pd

from app.artifacts import Bundle
from app.contracts import CLASSES, Regime

# Tanggal target menentukan model yang sah (BR-03): model tidak pernah dipakai pada data latihnya.
CRISIS_PERIOD = (date(2010, 1, 8), date(2010, 12, 31))
REFIT_FROM = date(2011, 1, 8)
COMPONENT_BY_REGIME = {"CRISIS_2007_2009": "val_pipeline_components", "REFIT_2007_2010": "pipeline_components"}


def regime_for(target: date) -> Regime | None:
    if CRISIS_PERIOD[0] <= target <= CRISIS_PERIOD[1]:
        return "CRISIS_2007_2009"
    if target >= REFIT_FROM:
        return "REFIT_2007_2010"
    return None


class SectorPredictor:
    algorithm: str

    def __init__(self, package: dict) -> None:
        self.package = package

    def predict_proba(self, features: pd.DataFrame, regime: Regime) -> np.ndarray:
        """Probabilitas (n, 3) berurutan inflasi, normal, deflasi."""
        parts = self.package[COMPONENT_BY_REGIME[regime]]
        matrix = features.reindex(columns=self.package["feature_cols"]).to_numpy(dtype=np.float64)
        if parts["pruner"] is not None:
            matrix = parts["pruner"].transform(matrix)
        matrix = parts["imputer"].transform(matrix)
        if parts["scaler"] is not None:
            matrix = parts["scaler"].transform(matrix)

        classifier = parts["classifier"]
        full = np.zeros((len(matrix), 3), dtype=np.float64)
        raw = classifier.predict_proba(matrix)
        for index, label in enumerate(classifier.classes_):
            full[:, int(label)] = raw[:, index]
        return full


class SvmRbfPredictor(SectorPredictor):
    algorithm = "SVM_RBF"


class RandomForestPredictor(SectorPredictor):
    algorithm = "RF"


class XgboostPredictor(SectorPredictor):
    algorithm = "XGBOOST"


STRATEGIES: dict[str, type[SectorPredictor]] = {
    cls.algorithm: cls for cls in (SvmRbfPredictor, RandomForestPredictor, XgboostPredictor)
}


class PredictorRegistry:
    def __init__(self, bundle: Bundle) -> None:
        self.bundle = bundle
        self.edm = importlib.import_module("edm_common")  # modul pipeline yang sudah diverifikasi
        self.predictors = {
            sector: STRATEGIES[bundle.manifest["models"][sector]["algorithm"]](package)
            for sector, package in bundle.packages.items()
        }

    def reflectors(self, sector: str) -> list[str]:
        return self.bundle.manifest["sectors"][sector]["reflectors"]

    def predict(self, sector: str, origin: date, windows: dict[str, list[float | None]], threshold: float) -> dict:
        reflectors = self.reflectors(sector)
        days = [origin - timedelta(days=offset) for offset in range(self.edm.WINDOW_DAYS - 1, -1, -1)]
        table = pd.DataFrame({"TANGGAL": pd.to_datetime(days)})
        for reflector in reflectors:
            values = windows.get(reflector, [None] * len(days))
            table[f"{reflector}_JARAK"] = np.array([np.nan if v is None else v for v in values], dtype=np.float64)

        features = self.edm.build_sector_features(table).iloc[[-1]]
        row = features.iloc[0]

        slopes, clipped = [], 0
        for reflector in reflectors:
            window = table[f"{reflector}_JARAK"].to_numpy()
            slope = row[f"{reflector}_SLOPE_7HARI"]
            raw = self.edm.causal_slope(window, clip=None)
            if not np.isnan(raw) and abs(raw) > self.edm.MAX_PHYSICAL_SLOPE:
                clipped += 1
            slopes.append({
                "reflectorCode": reflector,
                "measurements": int((~np.isnan(window)).sum()),
                "slopeMmPerDay": None if np.isnan(slope) else float(slope),
            })

        active = int(row["N_ACTIVE_REFLECTORS"])
        target = origin + timedelta(days=1)
        regime = regime_for(target)
        predictor = self.predictors.get(sector)
        if active == 0:
            ml_status = "NO_DATA"
        elif predictor is None:
            ml_status = "NO_MODEL"
        elif regime is None:
            ml_status = "OUT_OF_REGIME"
        else:
            ml_status = "OK"

        probabilities = predicted = None
        if ml_status == "OK":
            proba = predictor.predict_proba(features, regime)[0]
            probabilities = dict(zip(("pInflation", "pNormal", "pDeflation"), map(float, proba)))
            predicted = CLASSES[0 if proba[0] >= threshold else int(np.argmax(proba))]

        return {
            "sectorCode": sector,
            "originDate": origin,
            "targetDate": target,
            "dataStatus": "OK" if active > 0 else "DATA_TIDAK_CUKUP",
            "mlStatus": ml_status,
            "currentSlope": float(row["SECTOR_MEAN_SLOPE"]) if active > 0 else None,
            "activeReflectorCount": active,
            "clippedSlopeCount": clipped,
            "reflectorSlopes": slopes,
            "regime": regime if ml_status == "OK" else None,
            "algorithm": predictor.algorithm if ml_status == "OK" else None,
            "probabilities": probabilities,
            "predictedClass": predicted,
            "thresholdUsed": threshold,
            "featureVersion": self.bundle.manifest["featureVersion"],
        }

    def series(self, sector: str, start: date, end: date, history: dict[str, dict[date, float]]) -> list[dict]:
        """Satu titik per tanggal data dari start s.d. end; sama dengan memanggil predict per tanggal."""
        first = start - timedelta(days=self.edm.WINDOW_DAYS - 1)
        days = [first + timedelta(days=i) for i in range((end - first).days + 1)]
        table = pd.DataFrame({"TANGGAL": pd.to_datetime(days)})
        for reflector in self.reflectors(sector):
            values = history.get(reflector, {})
            table[f"{reflector}_JARAK"] = np.array([values.get(day, np.nan) for day in days], dtype=np.float64)

        features = self.edm.build_sector_features(table).iloc[self.edm.WINDOW_DAYS - 1:]
        origins = days[self.edm.WINDOW_DAYS - 1:]
        active = features["N_ACTIVE_REFLECTORS"].to_numpy()
        slopes = features["SECTOR_MEAN_SLOPE"].to_numpy()
        regimes = [regime_for(origin + timedelta(days=1)) for origin in origins]
        p_inflation: list[float | None] = [None] * len(origins)

        predictor = self.predictors.get(sector)
        if predictor is not None:
            for regime in COMPONENT_BY_REGIME:
                rows = [i for i, value in enumerate(regimes) if value == regime and active[i] > 0]
                if rows:
                    for i, proba in zip(rows, predictor.predict_proba(features.iloc[rows], regime)):
                        p_inflation[i] = float(proba[0])

        return [
            {
                "originDate": origin,
                "targetDate": origin + timedelta(days=1),
                "currentSlope": float(slopes[i]) if active[i] > 0 else None,
                "activeReflectorCount": int(active[i]),
                "regime": regimes[i] if p_inflation[i] is not None else None,
                "pInflation": p_inflation[i],
            }
            for i, origin in enumerate(origins)
        ]
