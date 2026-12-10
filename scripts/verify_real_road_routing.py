import urllib.request
import json

def test_route(start_lat, start_lon, end_lat, end_lon, label):
    print("=" * 60)
    print(f"TESTING REAL ROAD ROUTING: {label}")
    print("=" * 60)

    req_data = json.dumps({
        "start_latitude": start_lat,
        "start_longitude": start_lon,
        "end_latitude": end_lat,
        "end_longitude": end_lon,
        "avoid_high_risk": True,
        "max_risk_threshold": 0.70,
        "include_alternative_routes": True,
        "gamma": 2.0
    }).encode()

    req = urllib.request.Request(
        "http://127.0.0.1:8000/route/evacuate",
        data=req_data,
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        res = json.loads(resp.read().decode())

    print("Status:", res.get("status"))
    print("Provider:", res.get("routing_provider"))
    print("Message:", res.get("message"))

    p = res.get("primary_route", {})
    dist = p.get("total_distance_km")
    dur = p.get("estimated_time_minutes")
    risk = p.get("overall_hazard_risk")
    risk_level = p.get("overall_risk_level")
    coords = p.get("path_coordinates", [])
    steps = p.get("steps", [])

    print(f"Primary Road Distance: {dist} km")
    print(f"Estimated Drive Time: {dur} min")
    print(f"Hazard Risk: {risk} ({risk_level})")
    print(f"Total Road Coordinates: {len(coords)} points (Actual road bends & curves)")
    print(f"Total Navigation Steps: {len(steps)} steps")

    print("\nTurn-By-Turn Navigation Steps (First 6):")
    for s in steps[:6]:
        print(f"  Step {s['step_number']}: {s['instruction']} [{s['distance_km']} km]")

    alts = res.get("alternative_routes", [])
    print(f"\nAlternative Routes Count: {len(alts)}")
    for a in alts:
        print(f"  * {a.get('route_name')}: {a.get('total_distance_km')} km ({a.get('estimated_time_minutes')} min) - {len(a.get('path_coordinates', []))} coords")

    # Assertions
    assert res.get("status") == "success", "Expected status 'success'"
    assert len(coords) > 50, f"Expected >50 road coordinates (not straight line), got {len(coords)}"
    assert len(steps) > 0, "Expected turn-by-turn navigation steps"
    assert dist > 1.0, "Expected non-zero distance"
    print("\n--> TEST PASSED: Genuine road-network navigation confirmed!\n")

if __name__ == "__main__":
    # Test 1: Dehradun to Virbhadra/Rishikesh
    test_route(30.3165, 78.0322, 30.0700, 78.2850, "Dehradun to Virbhadra / Rishikesh")

    # Test 2: Haridwar to Rishikesh
    test_route(29.9457, 78.1642, 30.0869, 78.2676, "Haridwar to Rishikesh")

