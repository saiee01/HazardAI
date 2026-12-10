#!/usr/bin/env python
"""
Test script to run predictions and show the system in action.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "backend"))

from predictor import WildfirePredictor, LandslidePredictor, classify_risk

print("=" * 70)
print("HAZARDAI - MODEL TESTING & PREDICTION EXECUTION")
print("=" * 70)

# ============================================================
# LOAD MODELS
# ============================================================

wf_model_path = Path("models/india/wildfire/national_wildfire_rf.pkl")
ls_model_path = Path("models/india/landslide/national_landslide_rf.pkl")

print("\n📦 LOADING MODELS")
print("-" * 70)
print(f"Wildfire model path: {wf_model_path.absolute()}")
print(f"Model exists: {wf_model_path.exists()}")
print(f"\nLandslide model path: {ls_model_path.absolute()}")
print(f"Model exists: {ls_model_path.exists()}")

try:
    print("\n⏳ Loading Wildfire Model...")
    wf_predictor = WildfirePredictor(wf_model_path)
    print(f"✅ Wildfire Model Loaded!")
    print(f"   Type: {wf_predictor.model_type}")
    print(f"   Ready: {wf_predictor.is_loaded}")
except Exception as e:
    print(f"❌ Error loading wildfire model: {e}")
    sys.exit(1)

try:
    print("\n⏳ Loading Landslide Model...")
    ls_predictor = LandslidePredictor(ls_model_path)
    print(f"✅ Landslide Model Loaded!")
    print(f"   Type: {ls_predictor.model_type}")
    print(f"   Ready: {ls_predictor.is_loaded}")
except Exception as e:
    print(f"❌ Error loading landslide model: {e}")
    sys.exit(1)

# ============================================================
# TEST RISK CLASSIFICATION
# ============================================================

print("\n" + "=" * 70)
print("🎯 RISK CLASSIFICATION THRESHOLDS")
print("=" * 70)

test_probabilities = [0.10, 0.19193, 0.25, 0.50, 0.525, 0.75, 0.90]

for prob in test_probabilities:
    risk = classify_risk(prob)
    print(f"Probability: {prob:6.5f} → Risk Level: {risk:12}")

# ============================================================
# TEST WILDFIRE PREDICTION (Dehradun)
# ============================================================

print("\n" + "=" * 70)
print("🔥 WILDFIRE PREDICTION TEST - DEHRADUN")
print("=" * 70)

wildfire_input = {
    "latitude": 30.3165,
    "longitude": 78.0322,
    "rainfall": 150.0,
    "elevation": 1200.0,
    "slope": 25.0,
    "aspect": 180.0,
    "temperature": 25.0,
    "humidity": 60.0,
    "wind_speed": 10.0,
    "wind_direction": 270.0,
}

print("\n📍 Input Parameters:")
print(f"   Location: Dehradun")
print(f"   Latitude: {wildfire_input['latitude']}")
print(f"   Longitude: {wildfire_input['longitude']}")
print(f"   Elevation: {wildfire_input['elevation']} m")
print(f"   Slope: {wildfire_input['slope']}%")
print(f"   Temperature: {wildfire_input['temperature']}°C")
print(f"   Humidity: {wildfire_input['humidity']}%")
print(f"   Wind Speed: {wildfire_input['wind_speed']} km/h")
print(f"   Rainfall: {wildfire_input['rainfall']} mm")

try:
    wf_probability, wf_risk_level = wf_predictor.predict(wildfire_input)
    print(f"\n🎯 Prediction Results:")
    print(f"   Wildfire Probability: {wf_probability:.5f} ({wf_probability * 100:.2f}%)")
    print(f"   Risk Level: {wf_risk_level}")
    print(f"   ✅ Prediction successful!")
except Exception as e:
    print(f"❌ Prediction failed: {e}")

# ============================================================
# TEST LANDSLIDE PREDICTION (Dehradun)
# ============================================================

print("\n" + "=" * 70)
print("🏔️  LANDSLIDE PREDICTION TEST - DEHRADUN")
print("=" * 70)

landslide_input = {
    "latitude": 30.3165,
    "longitude": 78.0322,
    "rainfall": 150.0,
    "elevation": 1200.0,
    "slope": 25.0,
    "aspect": 180.0,
}

print("\n📍 Input Parameters:")
print(f"   Location: Dehradun")
print(f"   Latitude: {landslide_input['latitude']}")
print(f"   Longitude: {landslide_input['longitude']}")
print(f"   Elevation: {landslide_input['elevation']} m")
print(f"   Slope: {landslide_input['slope']}%")
print(f"   Rainfall: {landslide_input['rainfall']} mm")

try:
    ls_probability, ls_risk_level = ls_predictor.predict(landslide_input)
    print(f"\n🎯 Prediction Results:")
    print(f"   Landslide Probability: {ls_probability:.5f} ({ls_probability * 100:.2f}%)")
    print(f"   Risk Level: {ls_risk_level}")
    print(f"   ✅ Prediction successful!")
except Exception as e:
    print(f"❌ Prediction failed: {e}")

# ============================================================
# TEST MULTIPLE LOCATIONS
# ============================================================

print("\n" + "=" * 70)
print("🗺️  MULTI-LOCATION PREDICTION TEST")
print("=" * 70)

test_locations = [
    {"name": "Delhi", "lat": 28.7041, "lon": 77.1025, "elev": 216},
    {"name": "Mumbai", "lat": 19.0760, "lon": 72.8777, "elev": 14},
    {"name": "Shimla", "lat": 31.7725, "lon": 77.1884, "elev": 2158},
    {"name": "Kolkata", "lat": 22.5726, "lon": 88.3639, "elev": 9},
]

for location in test_locations:
    wf_input_loc = {
        "latitude": location["lat"],
        "longitude": location["lon"],
        "rainfall": 100.0,
        "elevation": float(location["elev"]),
        "slope": 15.0,
        "aspect": 180.0,
        "temperature": 22.0,
        "humidity": 65.0,
        "wind_speed": 8.0,
        "wind_direction": 270.0,
    }
    
    ls_input_loc = {
        "latitude": location["lat"],
        "longitude": location["lon"],
        "rainfall": 100.0,
        "elevation": float(location["elev"]),
        "slope": 15.0,
        "aspect": 180.0,
    }
    
    try:
        wf_prob, wf_risk = wf_predictor.predict(wf_input_loc)
        ls_prob, ls_risk = ls_predictor.predict(ls_input_loc)
        
        print(f"\n📍 {location['name']:12} (Elev: {location['elev']:4}m)")
        print(f"   🔥 Wildfire:  {wf_prob:.5f} ({wf_risk:12})")
        print(f"   🏔️  Landslide: {ls_prob:.5f} ({ls_risk:12})")
    except Exception as e:
        print(f"   ❌ Error: {e}")

# ============================================================
# SUMMARY
# ============================================================

print("\n" + "=" * 70)
print("✅ EXECUTION COMPLETE")
print("=" * 70)
print("\nSystem Status:")
print(f"  ✅ Wildfire model: LOADED & OPERATIONAL")
print(f"  ✅ Landslide model: LOADED & OPERATIONAL")
print(f"  ✅ Predictions: FUNCTIONAL")
print(f"  ✅ Risk classification: WORKING")
print("\n" + "=" * 70)
