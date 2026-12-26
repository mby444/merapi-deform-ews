from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from app.artifacts import artifact_dir, load_bundle


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Gagal keras bila artefak tidak sah: tidak ada mode tiruan.
    app.state.bundle = load_bundle(artifact_dir())
    yield


app = FastAPI(
    title="MerapiDeform EWS ML Service",
    version="1.0.0",
    description="Inferensi kausal per sektor dari pengukuran EDM asli (tanpa interpolasi). Tanpa database.",
    lifespan=lifespan,
)


@app.get("/api/v1/health")
def health(request: Request) -> dict:
    manifest = request.app.state.bundle.manifest
    return {
        "status": "HEALTHY",
        "featureVersion": manifest["featureVersion"],
        "generatedAt": manifest["generatedAt"],
        "models": sorted(request.app.state.bundle.packages),
    }
