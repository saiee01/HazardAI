# HazardAI: India-Wide Disaster Intelligence & Intelligent Evacuation System

**HazardAI** is an AI-powered multi-hazard disaster intelligence and dynamic evacuation platform. It integrates machine-learning hazard prediction (wildfire and landslide models) with a nationwide road-network routing engine and geocoding system to provide intelligent evacuation planning across all of India.

---

## 🌟 Key Capabilities

1. **India-Wide Road Network Routing (OSRM Engine)**
   - Calculates genuine road-following evacuation routes connecting any two locations in India.
   - Supports national highways, expressways, state highways, and local accessible roads.
   - Long-distance inter-state navigation across all 28 states and 8 union territories (e.g., Srinagar to Kanyakumari: 3,567 km).
   - Dynamic coordinate snapping to the nearest accessible road.
   - Multiple route options: **Fastest Route**, **Shortest Route**, and **Safest Available Route**.
   - Turn-by-turn navigation instructions with road names, maneuver types, distances, and drive times.
   - **Zero straight-line fallbacks**: Generates authentic road geometry or returns clear connectivity diagnostics.

2. **Google Maps-Style Navigation & Search**
   - India-wide place search and address autocomplete powered by OpenStreetMap Nominatim (`/geocode`).
   - Quick-select for major Indian metropolitan areas, state capitals, and hill stations.
   - Interactive map selection: click anywhere on India's map to set origin or destination.
   - One-click swap for origin and destination coordinates.

3. **Hazard-Aware Evacuation Intelligence**
   - Incorporates pre-trained **Wildfire** and **Landslide** Random Forest classifiers.
   - Dynamically evaluates hazard risk checkpoints along candidate road corridors.
   - **Coverage Transparency**: Full ML predictions are validated for the Uttarakhand training domain. Outside this domain, the system delivers standard road routing while explicitly notifying users of extrapolation limits.
   - User-configurable risk thresholds: automatically avoids high-hazard road segments when safer alternative corridors exist.

4. **Multi-Criteria Safe Haven & Shelter Recommendation**
   - Multi-Criteria Decision Analysis (MCDA) recommending vetted emergency shelters and accommodations.
   - Factors site hazard susceptibility, road accessibility, and physical proximity.

---

## 🏗️ Architecture

```
                               ┌──────────────────────────┐
                               │ React 19 + Vite Frontend │
                               │ (Leaflet Map + Tailwind) │
                               └────────────┬─────────────┘
                                            │ HTTP / JSON
                                            ▼
                               ┌──────────────────────────┐
                               │  FastAPI Backend (v3.0)  │
                               └──────┬────────────┬──────┘
                                      │            │
            ┌─────────────────────────┴────┐       └────────────────────────┐
            ▼                              ▼                                ▼
┌───────────────────────┐      ┌────────────────────────┐      ┌────────────────────────┐
│  OSRM Routing Engine  │      │  Hazard Predictors     │      │  OSM Nominatim Engine  │
│  (India Road Network) │      │  • Wildfire (10 feats) │      │  • Forward Geocoding   │
│  • Multi-corridor     │      │  • Landslide (6 feats) │      │  • Reverse Geocoding   │
│  • Turn-by-turn       │      │  • cKDTree Spatial DEM │      │  • India-filtered      │
└───────────────────────┘      └────────────────────────┘      └────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** with npm

### 1. Launch with One Click (Windows)
Double-click `run_all.bat` in the repository root. This launches both the backend and frontend in dedicated console windows:
- **Frontend Dashboard**: [http://127.0.0.1:5173](http://127.0.0.1:5173)
- **FastAPI Interactive Docs**: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

### 2. Manual Launch

**Backend:**
```bash
# Install Python requirements
pip install -r requirements.txt

# Start FastAPI server
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## 📡 API Reference

| Endpoint | Method | Description |
| :--- | :---: | :--- |
| `/health` | `GET` | Service health status and ML model readiness. |
| `/coverage` | `GET` | Details on routing engine coverage (India-wide) and ML model domain. |
| `/geocode` | `GET` | India-restricted forward/reverse place search via Nominatim (`?q=...` or `?lat=...&lon=...`). |
| `/route` | `POST` | Calculate primary and alternative road routes with hazard risk assessment. |
| `/route/alternatives` | `POST` | Explicitly requests multi-corridor alternatives (Fastest, Shortest, Safest). |
| `/route/safe` | `POST` | Enforces strict risk avoidance (`avoid_high_risk: true`). |
| `/predict/wildfire` | `POST` | Inference endpoint for 10-feature wildfire susceptibility model. |
| `/predict/landslide` | `POST` | Inference endpoint for 6-feature landslide probability model. |
| `/recommend/homestays` | `POST` | MCDA ranking of safe shelters and accommodations near a coordinate. |

---

## 🧪 Verified Test Journeys

The nationwide routing engine has been verified across key Indian routes:

1. **Dehradun → Rishikesh** (~42 km) — Intra-state mountain highway corridor.
2. **Dehradun → Delhi** (~231 km) — Hill-to-plains interstate corridor.
3. **Dehradun → Mumbai** (~1,547 km) — North-to-West cross-country trunk route.
4. **Delhi → Jaipur** (~285 km) — Delhi-Mumbai Expressway / NH 48 corridor.
5. **Mumbai → Pune** (~145 km) — Mumbai-Pune Expressway route.
6. **Bengaluru → Chennai** (~326 km) — South-Central interstate corridor.
7. **Kolkata → Hyderabad** (~1,430 km) — East-to-South trunk route.
8. **Srinagar → Kanyakumari** (~3,568 km) — Full North-to-South longitudinal spine of India.

---

## 🛡️ License
MIT License. See [LICENSE](LICENSE) for details.
