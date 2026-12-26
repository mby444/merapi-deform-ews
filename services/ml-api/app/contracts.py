from datetime import date
from datetime import date as Date
from typing import Literal

from pydantic import BaseModel, Field

Regime = Literal["CRISIS_2007_2009", "REFIT_2007_2010"]
DeformationClass = Literal["INFLATION", "NORMAL", "DEFLATION"]
DataStatus = Literal["OK", "DATA_TIDAK_CUKUP"]
MlStatus = Literal["OK", "NO_MODEL", "OUT_OF_REGIME", "NO_DATA"]

CLASSES: tuple[DeformationClass, ...] = ("INFLATION", "NORMAL", "DEFLATION")


class ReflectorWindow(BaseModel):
    reflectorCode: str = Field(min_length=3, max_length=6)
    distancesM: list[float | None] = Field(
        min_length=7, max_length=7, description="Jarak miring (m) hari t-6 s.d. t; null bila tidak diukur."
    )


class PredictRequest(BaseModel):
    originDate: date
    reflectors: list[ReflectorWindow] = Field(min_length=1)
    threshold: float = Field(default=0.30, ge=0.10, le=0.90)
    regime: Regime | None = None


class Probabilities(BaseModel):
    pInflation: float
    pNormal: float
    pDeflation: float


class ReflectorSlope(BaseModel):
    reflectorCode: str
    measurements: int
    slopeMmPerDay: float | None


class PredictResponse(BaseModel):
    sectorCode: str
    originDate: date
    targetDate: date
    dataStatus: DataStatus
    mlStatus: MlStatus
    currentSlope: float | None
    activeReflectorCount: int
    clippedSlopeCount: int
    reflectorSlopes: list[ReflectorSlope]
    regime: Regime | None
    algorithm: str | None
    probabilities: Probabilities | None
    predictedClass: DeformationClass | None
    thresholdUsed: float
    featureVersion: str


class Observation(BaseModel):
    date: Date
    distanceM: float = Field(gt=0, allow_inf_nan=False)


class ReflectorHistory(BaseModel):
    reflectorCode: str = Field(min_length=3, max_length=6)
    observations: list[Observation] = Field(max_length=4000)


class SeriesRequest(BaseModel):
    fromDate: date
    toDate: date
    reflectors: list[ReflectorHistory] = Field(min_length=1)


class SeriesPoint(BaseModel):
    originDate: date
    targetDate: date
    currentSlope: float | None
    activeReflectorCount: int
    regime: Regime | None
    pInflation: float | None


class ReplayRequest(BaseModel):
    threshold: float = Field(default=0.30, ge=0.10, le=0.90)
    sectorCode: str | None = Field(default=None, min_length=3, max_length=3)
