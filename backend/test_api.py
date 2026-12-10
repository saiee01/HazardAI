"""
test_api.py - Local test script for the Wildfire Prediction API.

Run from project root:
    python backend/test_api.py

Server must be running on http://127.0.0.1:8000
"""

import json
import sys
import httpx

BASE = "http://127.0.0.1:8000"


def divider(title):
    print()
    print("=" * 60)
    print(title)
    print("=" * 60)


def test_health():
    divider("TEST 1: GET /health")
    r = httpx.get(f"{BASE}/health", timeout=10)
    print(f"Status : {r.status_code}")
    print(f"Body   : {json.dumps(r.json(), indent=2)}")
    assert r.status_code == 200, "Expected 200"
    data = r.json()
    assert data["status"] in ("ok", "degraded"), f"Expected 'ok' or 'degraded', got {data['status']}"
    assert data.get("wildfire_model_loaded") is True or data.get("model_loaded") is True, "model_loaded should be True"
    assert data.get("wildfire_model_type") == "RandomForestClassifier" or data.get("model_type") == "RandomForestClassifier"
    print("PASS")



def test_predict_spec_example():
    divider("TEST 2: POST /predict/wildfire (API_SPECIFICATION.md example)")
    payload = {
        "latitude": 30.0668,
        "longitude": 79.0193,
        "rainfall": 2.4,
        "elevation": 1450,
        "slope": 25.3,
        "aspect": 180,
        "temperature": 28.5,
        "humidity": 42,
        "wind_speed": 4.8,
        "wind_direction": 210,
    }
    r = httpx.post(f"{BASE}/predict/wildfire", json=payload, timeout=30)
    print(f"Status : {r.status_code}")
    print(f"Body   : {json.dumps(r.json(), indent=2)}")
    assert r.status_code == 200, "Expected 200"
    data = r.json()
    assert "fire_probability" in data
    assert "risk_level" in data
    assert 0.0 <= data["fire_probability"] <= 1.0
    assert data["risk_level"] in ("Low", "Moderate", "High", "Very High")
    print("PASS")


def test_predict_low_risk():
    divider("TEST 3: POST /predict/wildfire (low-risk scenario)")
    payload = {
        "latitude": 20.0,
        "longitude": 75.0,
        "rainfall": 80.0,
        "elevation": 200,
        "slope": 2.0,
        "aspect": 90,
        "temperature": 18.0,
        "humidity": 90.0,
        "wind_speed": 1.0,
        "wind_direction": 45,
    }
    r = httpx.post(f"{BASE}/predict/wildfire", json=payload, timeout=30)
    print(f"Status : {r.status_code}")
    print(f"Body   : {json.dumps(r.json(), indent=2)}")
    assert r.status_code == 200
    print("PASS")


def test_predict_high_risk():
    divider("TEST 4: POST /predict/wildfire (high-risk scenario)")
    payload = {
        "latitude": 29.5,
        "longitude": 78.5,
        "rainfall": 0.0,
        "elevation": 2200,
        "slope": 45.0,
        "aspect": 270,
        "temperature": 42.0,
        "humidity": 8.0,
        "wind_speed": 18.0,
        "wind_direction": 270,
    }
    r = httpx.post(f"{BASE}/predict/wildfire", json=payload, timeout=30)
    print(f"Status : {r.status_code}")
    print(f"Body   : {json.dumps(r.json(), indent=2)}")
    assert r.status_code == 200
    print("PASS")


def test_validation_error_humidity():
    divider("TEST 5: POST /predict/wildfire (humidity=150, expect 422)")
    payload = {
        "latitude": 30.0668,
        "longitude": 79.0193,
        "rainfall": 2.4,
        "elevation": 1450,
        "slope": 25.3,
        "aspect": 180,
        "temperature": 28.5,
        "humidity": 150,  # invalid: > 100
        "wind_speed": 4.8,
        "wind_direction": 210,
    }
    r = httpx.post(f"{BASE}/predict/wildfire", json=payload, timeout=10)
    print(f"Status : {r.status_code}  (expected 422)")
    print(f"Body   : {json.dumps(r.json(), indent=2)}")
    assert r.status_code == 422, f"Expected 422, got {r.status_code}"
    print("PASS")


def test_validation_error_missing_field():
    divider("TEST 6: POST /predict/wildfire (missing temperature, expect 422)")
    payload = {
        "latitude": 30.0668,
        "longitude": 79.0193,
        "rainfall": 2.4,
        "elevation": 1450,
        "slope": 25.3,
        "aspect": 180,
        # temperature is missing
        "humidity": 42,
        "wind_speed": 4.8,
        "wind_direction": 210,
    }
    r = httpx.post(f"{BASE}/predict/wildfire", json=payload, timeout=10)
    print(f"Status : {r.status_code}  (expected 422)")
    print(f"Body   : {json.dumps(r.json(), indent=2)}")
    assert r.status_code == 422, f"Expected 422, got {r.status_code}"
    print("PASS")


if __name__ == "__main__":
    print("Wildfire API Test Suite")
    print("Target:", BASE)

    tests = [
        test_health,
        test_predict_spec_example,
        test_predict_low_risk,
        test_predict_high_risk,
        test_validation_error_humidity,
        test_validation_error_missing_field,
    ]

    passed = 0
    failed = 0
    for test in tests:
        try:
            test()
            passed += 1
        except Exception as exc:
            print(f"FAIL: {exc}")
            failed += 1

    print()
    print("=" * 60)
    print(f"Results: {passed} passed, {failed} failed out of {len(tests)} tests")
    print("=" * 60)
    sys.exit(0 if failed == 0 else 1)
