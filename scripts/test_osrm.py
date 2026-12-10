import urllib.request
import json

def fetch_route(lat1, lon1, lat2, lon2):
    url = f"https://router.project-osrm.org/route/v1/driving/{lon1},{lat1};{lon2},{lat2}?overview=full&geometries=geojson&steps=true&alternatives=true"
    req = urllib.request.Request(url, headers={"User-Agent": "DisasterHazardRouting/1.0"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode())

data = fetch_route(30.3165, 78.0322, 30.0869, 78.2676)
routes = data.get("routes", [])
print("Found routes:", len(routes))
for i, r in enumerate(routes):
    print(f"Route {i}: dist={r['distance']/1000.0:.2f}km, dur={r['duration']/60.0:.1f}min, coords={len(r['geometry']['coordinates'])}")
    for j, s in enumerate(r['legs'][0]['steps'][:6]):
        m = s.get("maneuver", {})
        m_type = m.get("type", "")
        m_mod = m.get("modifier", "")
        name = s.get("name") or "unnamed road"
        dist = s.get("distance", 0)
        print(f"  Step {j+1}: {m_type} {m_mod} onto {name} ({dist:.0f}m)")

