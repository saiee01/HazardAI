import json
import urllib.request

def test_endpoints():
    print("Testing GET /regions...")
    req = urllib.request.Request("http://127.0.0.1:8000/regions")
    with urllib.request.urlopen(req) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        print(f"Total states: {res.get('total_states')}")
        print("Sample states:", [r["state_name"] for r in res["regions"][:5]])

    print("\nTesting POST /predict/landslide in Uttarakhand...")
    payload_ut = {
        "latitude": 30.557,
        "longitude": 79.560,
        "rainfall": 35.29,
        "elevation": 2000.0,
        "slope": 30.0,
        "aspect": 180.0
    }
    req = urllib.request.Request(
        "http://127.0.0.1:8000/predict/landslide",
        data=json.dumps(payload_ut).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        print("Uttarakhand response:", res)

    print("\nTesting POST /predict/landslide in Kerala (National Model)...")
    payload_kl = {
        "latitude": 10.8505,
        "longitude": 76.2711,
        "rainfall": 65.0,
        "elevation": 950.0,
        "slope": 32.0,
        "aspect": 220.0
    }
    req = urllib.request.Request(
        "http://127.0.0.1:8000/predict/landslide",
        data=json.dumps(payload_kl).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        print("Kerala response:", res)

if __name__ == "__main__":
    test_endpoints()
