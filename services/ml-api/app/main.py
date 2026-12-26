from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.artifacts import artifact_dir, load_bundle
from app.predictor import PredictorRegistry
from app.routes import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Gagal keras bila artefak tidak sah: tidak ada mode tiruan.
    app.state.registry = PredictorRegistry(load_bundle(artifact_dir()))
    yield


app = FastAPI(
    title="MerapiDeform EWS ML Service",
    version="1.0.0",
    description="Inferensi kausal per sektor dari pengukuran EDM asli (tanpa interpolasi). Tanpa database.",
    lifespan=lifespan,
)
app.include_router(router)
