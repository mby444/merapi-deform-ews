"""TC-07: pada ambang 0,30 replay harus sama dengan laporan pipeline."""

import pandas as pd
import pytest

from app.artifacts import artifact_dir
from app.replay import REGIME_LABELS

REPORTS = artifact_dir() / "reports"
METHODS = {
    "ML": "Proposed ML (P_inf >= 0.30)",
    "ARGMAX": "Standard ML Argmax (P_inf >= 0.50)",
    "RULE": "Rule-Based Slope (< -2.0 mm/d)",
}


@pytest.fixture(scope="module")
def replay(client):
    response = client.post("/api/v1/backtest/replay", json={"threshold": 0.30})
    assert response.status_code == 200
    return {item["regime"]: item for item in response.json()["regimes"]}


def percent(value):
    return "N/A" if value is None else f"{value * 100:.1f}%"


def test_metrics_equal_the_pipeline_report(replay):
    report = pd.read_csv(REPORTS / "EWS_HELD_OUT_SIMULATION_SUMMARY.csv", keep_default_na=False)
    checked = 0
    for regime, result in replay.items():
        for row in result["metrics"]:
            expected = report[
                (report["Sector"] == row["sectorCode"])
                & (report["Evaluation_Regime"] == REGIME_LABELS[regime])
                & (report["Method"] == METHODS[row["method"]])
            ].iloc[0]
            assert row["supportC0"] == expected["Support_C0"]
            assert percent(row["recallC0"]) == expected["Recall_C0"]
            assert percent(row["precisionC0"]) == expected["Precision_C0"]
            assert round(row["macroF1"], 4) == expected["Macro_F1"]
            assert row["falseAlarms"] == expected["False_Alarms_Total"]
            assert round(row["falseAlarmsPerYear"], 2) == expected["False_Alarms_Per_Year"]
            checked += 1
    assert checked == len(report) == 24


def test_lead_time_equals_the_pipeline_report(replay):
    report = pd.read_csv(REPORTS / "EWS_LEADTIME_SUMMARY.csv")
    for regime, result in replay.items():
        rows = report[report["Evaluation_Regime"] == REGIME_LABELS[regime]]
        for row in result["leadTime"]:
            expected = rows[rows["Method"] == METHODS[row["method"]]].iloc[0]
            assert row["totalEpisodes"] == expected["Total_Episodes"]
            assert f"{row['detected']}/{row['totalEpisodes']}" == expected["Detected_By_Onset_N"].split()[0]
            assert f"{row['warnedAhead']}/{row['totalEpisodes']}" == expected["Advance_Warning_Ge1d_N"].split()[0]
            assert row["meanLeadDays"] == expected["Mean_Lead_Days"]
            assert row["medianLeadDays"] == expected["Median_Lead_Days"]


def test_episode_dates_are_physical_days(replay):
    """Alarm aturan dengan lead 0 terbit tepat pada hari onset."""
    episodes = replay["CRISIS_2007_2009"]["episodes"]
    assert len(episodes) == 20
    for episode in episodes:
        if episode["ruleLeadDays"] == 0:
            assert episode["ruleIssuedDate"] == episode["onsetDate"]


def test_replay_threshold_and_sector(client):
    low = client.post("/api/v1/backtest/replay", json={"threshold": 0.1, "sectorCode": "SEL"}).json()
    high = client.post("/api/v1/backtest/replay", json={"threshold": 0.9, "sectorCode": "SEL"}).json()

    def alarms(body):
        return sum(m["falseAlarms"] for r in body["regimes"] for m in r["metrics"] if m["method"] == "ML")

    assert alarms(low) > alarms(high)
    assert len(low["chanceBaseline"]) == 6
    assert client.post("/api/v1/backtest/replay", json={"sectorCode": "DEL"}).status_code == 422
    assert client.post("/api/v1/backtest/replay", json={"threshold": 0.95}).status_code == 422
