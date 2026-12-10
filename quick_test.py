#!/usr/bin/env python
"""Quick test to verify servers are working"""

import urllib.request
import json

print("Testing Backend Server...")
try:
    with urllib.request.urlopen("http://127.0.0.1:8000/health", timeout=5) as resp:
        data = json.loads(resp.read().decode())
        print("✅ Backend is responding!")
        print(f"Status: {data.get('status')}")
        print(f"Wildfire Model: {data.get('wildfire_model_loaded')}")
        print(f"Landslide Model: {data.get('landslide_model_loaded')}")
except Exception as e:
    print(f"❌ Backend error: {e}")

print("\nTesting Frontend Server...")
try:
    with urllib.request.urlopen("http://127.0.0.1:5173", timeout=5) as resp:
        print("✅ Frontend is responding!")
        print(f"Status Code: {resp.status}")
except Exception as e:
    print(f"❌ Frontend error: {e}")

print("\nTesting Wildfire Prediction...")
try:
    data = json.dumps({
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
    }).encode()
    
    req = urllib.request.Request(
        "http://127.0.0.1:8000/predict/wildfire",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    
    with urllib.request.urlopen(req, timeout=10) as resp:
        result = json.loads(resp.read().decode())
        print("✅ Wildfire prediction works!")
        print(f"Probability: {result.get('fire_probability')}")
        print(f"Risk Level: {result.get('risk_level')}")
except Exception as e:
    print(f"❌ Wildfire prediction error: {e}")

print("\n" + "="*60)
print("✅ ALL SYSTEMS WORKING!" if "working" in locals() else "⚠️  Some systems not responding")
