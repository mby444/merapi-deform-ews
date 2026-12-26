"""NFR-01 / TC-09: paling lama 2 detik untuk 1.000 baris inferensi atau replay satu sektor setahun."""

import time
from datetime import date, timedelta

LIMIT_SECONDS = 2.0


def timed(call):
    start = time.perf_counter()
    response = call()
    assert response.status_code == 200
    return response, time.perf_counter() - start


def test_batch_of_more_than_1000_rows(client):
    start = date(2012, 1, 1)
    days = [start + timedelta(days=i) for i in range(-6, 365)]
    body = {
        "fromDate": str(start),
        "toDate": str(days[-1]),
        "reflectors": [
            {"reflectorCode": f"RB{n}", "observations": [{"date": str(d), "distanceM": 4000 + n + i * 1e-4}
                                                        for i, d in enumerate(days) if i % 2 == 0]}
            for n in range(1, 8)
        ],
    }
    assert sum(len(r["observations"]) for r in body["reflectors"]) >= 1000
    response, seconds = timed(lambda: client.post("/api/v1/predict/series/BAB", json=body))
    assert len(response.json()) == 365
    assert seconds < LIMIT_SECONDS


def test_replay_of_the_largest_sector(client):
    _, seconds = timed(lambda: client.post("/api/v1/backtest/replay", json={"sectorCode": "BAB", "threshold": 0.45}))
    assert seconds < LIMIT_SECONDS


def test_registry_lists_kept_features(client):
    rows = client.get("/api/v1/models/registry").json()
    assert all(len(row["keptFeatureNames"]) == row["keptFeatures"] for row in rows)
    assert {row["featureVersion"] for row in rows} == {"edm-measured-v1"}
