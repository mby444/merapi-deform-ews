import shutil

import pytest

from app.artifacts import ArtifactError, artifact_dir, load_bundle


def test_health_reports_the_four_sector_models(client):
    body = client.get("/api/v1/health").json()
    assert body["status"] == "HEALTHY"
    assert body["models"] == ["BAB", "JRA", "KAL", "SEL"]


def test_tampered_model_is_rejected(tmp_path):
    copy = tmp_path / "artifacts"
    shutil.copytree(artifact_dir(), copy)
    with open(copy / "models" / "best_model_BAB.pkl", "ab") as handle:
        handle.write(b"x")
    with pytest.raises(ArtifactError, match="SHA-256"):
        load_bundle(copy)


def test_missing_manifest_is_rejected(tmp_path):
    with pytest.raises(ArtifactError, match="manifest"):
        load_bundle(tmp_path)
