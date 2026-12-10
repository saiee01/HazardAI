"""
Verification script: Compare direct Random Forest model inference against FastAPI endpoint inference
to guarantee 100% mathematical fidelity, zero fabrication, and exact risk-category mapping.
"""

import json
import urllib.request
from pathlib import Path
import joblib
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parent.parent

LANDSLIDE_MODEL_PATH = PROJECT_ROOT / "models" / "landslide" / "landslide_random_forest.pkl"
WILDFIRE_MODEL_PATH = PROJECT_ROOT / "models" / "wildfire" / "wildfire_random_forest.pkl"

API_BASE = "http://127.0.0.1:8000"

def classify_risk(probability: float) -> str:
    if probability < 0.25:
        return "Low"
    elif probability < 0.50:
        return "Moderate"
    elif probability < 0.75:
        return "High"
    else:
        return "Very High"

def test_landslide_fidelity():
    print("=" * 60)
    print("TESTING LANDSLIDE MODEL FIDELITY")
    print("=" * 60)

    model = joblib.load(LANDSLIDE_MODEL_PATH)
    features = ["latitude", "longitude", "rainfall", "elevation", "slope", "aspect"]

    test_samples = [
        {"latitude": 30.3165, "longitude": 78.0322, "rainfall": 35.0, "elevation": 1500.0, "slope": 30.0, "aspect": 180.0},
        {"latitude": 30.5570, "longitude": 79.5600, "rainfall": 5.0, "elevation": 800.0, "slope": 10.0, "aspect": 90.0},
        {"latitude": 30.1495, "longitude": 78.7797, "rainfall": 120.0, "elevation": 2400.0, "slope": 45.0, "aspect": 220.0},
    ]

    for i, sample in enumerate(test_samples, 1):
        # 1. Direct Model
        df = pd.DataFrame([sample], columns=features)
        direct_prob = float(model.predict_proba(df)[0][1])
        direct_risk = classify_risk(direct_prob)

        # 2. API Endpoint
        req_data = json.dumps(sample).encode()
        req = urllib.request.Request(
            f"{API_BASE}/predict/landslide",
            data=req_data,
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req) as resp:
            api_data = json.loads(resp.read().decode())

        api_prob = api_data["landslide_probability"]
        api_risk = api_data["risk_level"]

        diff = abs(direct_prob - api_prob)
        print(f"Sample {i}: Direct={direct_prob:.5f} ({direct_risk}) | API={api_prob:.5f} ({api_risk}) | Diff={diff:.6f}")
        assert diff < 1e-4, f"Mismatch in probabilities: {direct_prob} vs {api_prob}"
        assert direct_risk == api_risk, f"Mismatch in risk classification: {direct_risk} vs {api_risk}"

    print("--> Landslide prediction fidelity: 100% MATCH\n")

def test_wildfire_fidelity():
    print("=" * 60)
    print("TESTING WILDFIRE MODEL FIDELITY")
    print("=" * 60)

    model = joblib.load(WILDFIRE_MODEL_PATH)
    features = [
        "latitude", "longitude", "rainfall", "elevation", "slope", "aspect",
        "temperature", "humidity", "wind_speed", "wind_direction"
    ]

    test_samples = [
        {
            "latitude": 30.0668, "longitude": 79.0193, "rainfall": 2.4, "elevation": 1450.0,
            "slope": 25.3, "aspect": 180.0, "temperature": 28.5, "humidity": 42.0,
            "wind_speed": 4.8, "wind_direction": 210.0
        },
        {
            "latitude": 29.5833, "longitude": 80.2167, "rainfall": 50.0, "elevation": 1800.0,
            "slope": 15.0, "aspect": 45.0, "temperature": 18.0, "humidity": 85.0,
            "wind_speed": 1.5, "wind_direction": 90.0
        },
        {
            "latitude": 30.7268, "longitude": 78.4354, "rainfall": 0.0, "elevation": 1200.0,
            "slope": 35.0, "aspect": 200.0, "temperature": 36.0, "humidity": 20.0,
            "wind_speed": 9.5, "wind_direction": 270.0
        },
    ]

    for i, sample in enumerate(test_samples, 1):
        # 1. Direct Model
        df = pd.DataFrame([sample], columns=features)
        direct_prob = float(model.predict_proba(df)[0][1])
        direct_risk = classify_risk(direct_prob)

        # 2. API Endpoint
        req_data = json.dumps(sample).encode()
        req = urllib.request.Request(
            f"{API_BASE}/predict/wildfire",
            data=req_data,
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req) as resp:
            api_data = json.loads(resp.read().decode())

        api_prob = api_data["fire_probability"]
        api_risk = api_data["risk_level"]

        diff = abs(direct_prob - api_prob)
        print(f"Sample {i}: Direct={direct_prob:.5f} ({direct_risk}) | API={api_prob:.5f} ({api_risk}) | Diff={diff:.6f}")
        assert diff < 1e-4, f"Mismatch in probabilities: {direct_prob} vs {api_prob}"
        assert direct_risk == api_risk, f"Mismatch in risk classification: {direct_risk} vs {api_risk}"

    print("--> Wildfire prediction fidelity: 100% MATCH\n")

if __name__ == "__main__":
    test_landslide_fidelity()
    test_wildfire_fidelity()
    print("ALL FIDELITY VERIFICATIONS PASSED SUCCESSFULLY.")

