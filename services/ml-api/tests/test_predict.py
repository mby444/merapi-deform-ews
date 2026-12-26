from datetime import date, timedelta

import pandas as pd
import pytest

from app.artifacts import artifact_dir

ARTIFACTS = artifact_dir()


def daily_table(sector):
    return pd.read_csv(ARTIFACTS / "data" / f"dataset_{sector}.csv", parse_dates=["TANGGAL"]).set_index("TANGGAL")


def window(table, origin):
    days = pd.date_range(origin - timedelta(days=6), origin)
    frame = table.reindex(days)
    return [
        {"reflectorCode": column[:-6], "distancesM": [None if pd.isna(v) else float(v) for v in frame[column]]}
        for column in table.columns
    ]


def predict(client, sector, origin, reflectors, **extra):
    return client.post(
        f"/api/v1/predict/sector/{sector}",
        json={"originDate": origin.isoformat(), "reflectors": reflectors, **extra},
    )


def synthetic(origin, distances, sector="SEL", **extra):
    return [{"reflectorCode": "RS1", "distancesM": distances}]


# TC-03: layanan inferensi harus sama dengan pipeline untuk 4 sektor x 2 rezim.
@pytest.mark.parametrize("sector", ["BAB", "JRA", "KAL", "SEL"])
def test_matches_pipeline_probabilities_and_slopes(client, sector):
    expected = pd.read_csv(ARTIFACTS / "reference" / "expected_probabilities.csv", parse_dates=["targetDate"])
    expected = expected[expected["sector"] == sector]
    table = daily_table(sector)
    assert set(expected["regime"]) == {"CRISIS_2007_2009", "REFIT_2007_2010"}

    for row in expected.itertuples():
        origin = (row.targetDate - timedelta(days=1)).date()
        body = predict(client, sector, origin, window(table, origin)).json()
        assert (body["mlStatus"], body["regime"]) == ("OK", row.regime), (origin, body)
        assert body["currentSlope"] == pytest.approx(row.currentSlope, abs=1e-9), origin
        probabilities = body["probabilities"]
        assert probabilities["pInflation"] == pytest.approx(row.pInflation, abs=1e-6), origin
        assert probabilities["pNormal"] == pytest.approx(row.pNormal, abs=1e-6), origin
        assert probabilities["pDeflation"] == pytest.approx(row.pDeflation, abs=1e-6), origin
        assert sum(probabilities.values()) == pytest.approx(1.0, abs=1e-3)


# TC-02: minimal 3 pengukuran asli, tanpa isian.
def test_two_measurements_are_not_enough_and_three_are(client):
    origin = date(2012, 3, 10)
    two = [3000.0, None, None, None, None, None, 2999.98]
    body = predict(client, "SEL", origin, synthetic(origin, two)).json()
    assert (body["dataStatus"], body["mlStatus"], body["currentSlope"], body["probabilities"]) == (
        "DATA_TIDAK_CUKUP", "NO_DATA", None, None)

    three = [3000.0, None, None, 2999.99, None, None, 2999.98]
    body = predict(client, "SEL", origin, synthetic(origin, three)).json()
    assert body["dataStatus"] == "OK"
    assert body["currentSlope"] == pytest.approx(-10 / 3, abs=1e-6)
    assert body["activeReflectorCount"] == 1


def test_extreme_slope_is_clipped(client):
    origin = date(2012, 3, 10)
    body = predict(client, "SEL", origin, synthetic(origin, [3000, 2999.8, 2999.6, 2999.4, 2999.2, 2999, 2998.8])).json()
    assert body["currentSlope"] == -100.0
    assert body["clippedSlopeCount"] == 1


def test_del_has_slope_but_no_model(client):
    origin = date(2012, 3, 10)
    reflectors = [{"reflectorCode": "RD1", "distancesM": [3000.0, None, None, 2999.99, None, None, 2999.98]}]
    body = predict(client, "DEL", origin, reflectors).json()
    assert (body["mlStatus"], body["probabilities"], body["algorithm"]) == ("NO_MODEL", None, None)
    assert body["currentSlope"] < 0


@pytest.mark.parametrize("origin", [date(2009, 6, 1), date(2010, 1, 3), date(2010, 12, 31)])
def test_training_and_embargo_dates_have_no_probabilities(client, origin):
    body = predict(client, "SEL", origin, synthetic(origin, [3000.0] * 7)).json()
    assert (body["mlStatus"], body["probabilities"]) == ("OUT_OF_REGIME", None)
    assert body["currentSlope"] == pytest.approx(0.0)


@pytest.mark.parametrize("origin,regime", [(date(2010, 6, 1), "REFIT_2007_2010"), (date(2012, 6, 1), "CRISIS_2007_2009")])
def test_wrong_regime_is_rejected_both_ways(client, origin, regime):
    response = predict(client, "SEL", origin, synthetic(origin, [3000.0] * 7), regime=regime)
    assert response.status_code == 422


def test_invalid_requests_are_rejected(client):
    origin = date(2012, 3, 10)
    good = [3000.0] * 7
    assert predict(client, "MRI", origin, synthetic(origin, good)).status_code == 422
    assert predict(client, "XXX", origin, synthetic(origin, good)).status_code == 422
    assert predict(client, "BAB", origin, synthetic(origin, good)).status_code == 422  # RS1 bukan milik BAB
    assert predict(client, "SEL", origin, synthetic(origin, good + [3000.0])).status_code == 422
    assert predict(client, "SEL", origin, synthetic(origin, [-1.0] * 7)).status_code == 422
    assert predict(client, "SEL", origin, synthetic(origin, good) * 2).status_code == 422


def test_registry_lists_eight_bundles(client):
    bundles = client.get("/api/v1/models/registry").json()
    assert len(bundles) == 8
    assert {b["sectorCode"] for b in bundles} == {"BAB", "JRA", "KAL", "SEL"}


def test_differences_from_the_evaluation_matrices_never_change_an_alert(client):
    manifest = client.app.state.registry.bundle.manifest
    assert manifest["evaluationDifferences"]["alertFlips"] == 0
    assert manifest["evaluationDifferences"]["maxAbs"] < 0.01


def test_series_equals_single_day_predictions(client):
    start = date(2011, 3, 1)
    history = {
        reflector: {start + timedelta(days=i): 4000 - i * step / 1000 + (i % 3) / 10000 for i in range(0, 30, 2)}
        for reflector, step in (("RS1", 3.0), ("RS2", 1.0))
    }
    body = {
        "fromDate": "2011-03-10",
        "toDate": "2011-03-20",
        "reflectors": [
            {"reflectorCode": code, "observations": [{"date": str(d), "distanceM": v} for d, v in values.items()]}
            for code, values in history.items()
        ],
    }
    points = client.post("/api/v1/predict/series/SEL", json=body).json()
    assert len(points) == 11

    for point in points:
        origin = date.fromisoformat(point["originDate"])
        window = [origin - timedelta(days=offset) for offset in range(6, -1, -1)]
        single = client.post("/api/v1/predict/sector/SEL", json={
            "originDate": point["originDate"],
            "reflectors": [
                {"reflectorCode": code, "distancesM": [values.get(day) for day in window]}
                for code, values in history.items()
            ],
        }).json()
        assert point["currentSlope"] == single["currentSlope"]
        assert point["activeReflectorCount"] == single["activeReflectorCount"]
        expected = single["probabilities"]["pInflation"] if single["probabilities"] else None
        assert point["pInflation"] == expected


def test_series_rejects_bad_ranges(client):
    body = {"fromDate": "2011-03-10", "toDate": "2011-03-01", "reflectors": [{"reflectorCode": "RS1", "observations": []}]}
    assert client.post("/api/v1/predict/series/SEL", json=body).status_code == 422
    assert client.post("/api/v1/predict/series/MRI", json={**body, "toDate": "2011-03-12"}).status_code == 422
