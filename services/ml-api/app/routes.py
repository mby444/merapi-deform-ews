import math

from fastapi import APIRouter, HTTPException, Request

from app.contracts import PredictRequest, PredictResponse, ReplayRequest, SeriesPoint, SeriesRequest
from app.predictor import PredictorRegistry, regime_for

router = APIRouter(prefix="/api/v1")
KEPT_KEY = {"CRISIS_2007_2009": "kept_features_val", "REFIT_2007_2010": "kept_features"}


def get_registry(request: Request) -> PredictorRegistry:
    return request.app.state.registry


def require_sector(registry: PredictorRegistry, code: str) -> str:
    sector = code.upper()
    if sector == "MRI":
        raise HTTPException(422, "Sektor MRI dikecualikan dari pemodelan (BR-01).")
    if sector not in registry.bundle.manifest["sectors"]:
        raise HTTPException(422, f"Kode sektor '{code}' tidak dikenal.")
    return sector


@router.get("/health")
def health(request: Request) -> dict:
    registry = get_registry(request)
    manifest = registry.bundle.manifest
    return {
        "status": "HEALTHY",
        "featureVersion": manifest["featureVersion"],
        "generatedAt": manifest["generatedAt"],
        "models": sorted(registry.predictors),
    }


@router.get("/models/registry")
def models_registry(request: Request) -> list[dict]:
    registry = get_registry(request)
    manifest = registry.bundle.manifest
    return [
        {
            "sectorCode": sector,
            "regime": regime,
            "algorithm": model["algorithm"],
            "hyperparameters": model["hyperparameters"],
            "candidateFeatures": model["candidateFeatures"],
            "keptFeatures": model["keptFeatures"][regime],
            "featureVersion": manifest["featureVersion"],
            "keptFeatureNames": list(registry.predictors[sector].package[KEPT_KEY[regime]]),
            **metrics,
        }
        for sector, model in sorted(manifest["models"].items())
        for regime, metrics in model["regimes"].items()
    ]


@router.post("/predict/sector/{sector_code}", response_model=PredictResponse)
def predict_sector(sector_code: str, payload: PredictRequest, request: Request) -> dict:
    registry = get_registry(request)
    sector = require_sector(registry, sector_code)

    known = set(registry.reflectors(sector))
    windows: dict[str, list[float | None]] = {}
    for item in payload.reflectors:
        code = item.reflectorCode.upper()
        if code not in known or code in windows:
            raise HTTPException(422, f"Reflektor '{item.reflectorCode}' tidak sah atau ganda untuk sektor {sector}.")
        if any(v is not None and not (math.isfinite(v) and v > 0) for v in item.distancesM):
            raise HTTPException(422, f"Jarak reflektor {code} harus positif dan terbatas.")
        windows[code] = item.distancesM

    if payload.regime is not None:
        expected = regime_for(payload.originDate.fromordinal(payload.originDate.toordinal() + 1))
        if payload.regime != expected:
            raise HTTPException(422, f"Rezim {payload.regime} tidak sah untuk tanggal data {payload.originDate} (BR-03).")

    return registry.predict(sector, payload.originDate, windows, payload.threshold)


MAX_SERIES_DAYS = 3000


@router.post("/predict/series/{sector_code}", response_model=list[SeriesPoint])
def predict_series(sector_code: str, payload: SeriesRequest, request: Request) -> list[dict]:
    registry = get_registry(request)
    sector = require_sector(registry, sector_code)
    if not 0 <= (payload.toDate - payload.fromDate).days < MAX_SERIES_DAYS:
        raise HTTPException(422, f"Rentang tanggal harus 1 s.d. {MAX_SERIES_DAYS} hari.")

    known = set(registry.reflectors(sector))
    history: dict[str, dict] = {}
    for item in payload.reflectors:
        code = item.reflectorCode.upper()
        if code not in known or code in history:
            raise HTTPException(422, f"Reflektor '{item.reflectorCode}' tidak sah atau ganda untuk sektor {sector}.")
        history[code] = {point.date: point.distanceM for point in item.observations}

    return registry.series(sector, payload.fromDate, payload.toDate, history)


@router.post("/backtest/replay")
def backtest_replay(payload: ReplayRequest, request: Request) -> dict:
    registry = get_registry(request)
    sector = None
    if payload.sectorCode is not None:
        sector = require_sector(registry, payload.sectorCode)
        if sector not in registry.predictors:
            raise HTTPException(422, f"Sektor {sector} belum memiliki model, tidak ada yang dapat diputar ulang.")
    return request.app.state.replay.replay(payload.threshold, sector)
