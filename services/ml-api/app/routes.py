import math

from fastapi import APIRouter, HTTPException, Request

from app.contracts import PredictRequest, PredictResponse
from app.predictor import PredictorRegistry, regime_for

router = APIRouter(prefix="/api/v1")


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
    manifest = get_registry(request).bundle.manifest
    return [
        {
            "sectorCode": sector,
            "regime": regime,
            "algorithm": model["algorithm"],
            "hyperparameters": model["hyperparameters"],
            "candidateFeatures": model["candidateFeatures"],
            "keptFeatures": model["keptFeatures"][regime],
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
