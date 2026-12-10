# AI-Powered Multi-Hazard Prediction, Dynamic Evacuation & Route Planning Backend

FastAPI inference and dynamic evacuation routing backend for Uttarakhand region.

---

## Overview

This backend loads pre-trained **Random Forest Classifiers** for **Wildfire** and **Landslide** hazard prediction, and provides dynamic evacuation route planning and safe accommodation recommendations based on real public data.

* **Existing ML Models**: `models/wildfire/wildfire_random_forest.pkl` & `models/landslide/landslide_random_forest.pkl` remain **100% untouched**.
* **Zero Model Retraining**: Neither model is retrained or modified at runtime.
* **Strict Non-Fabrication**: Zero fake road networks, fake homestays, fake prices, ratings, or hardcoded weather constants.

---

## REST API Endpoints

### 1. Health Status
* **`GET /health`**
* Returns status of loaded models and backend readiness.

### 2. Hazard Prediction Endpoints
* **`POST /predict/wildfire`**
  * Input: 10 features (`latitude`, `longitude`, `rainfall`, `elevation`, `slope`, `aspect`, `temperature`, `humidity`, `wind_speed`, `wind_direction`).
  * Output: `fire_probability` (0.0–1.0) and `risk_level` ("Low", "Moderate", "High", "Very High").
* **`POST /predict/landslide`**
  * Input: 6 features (`latitude`, `longitude`, `rainfall`, `elevation`, `slope`, `aspect`).
  * Output: `landslide_probability` (0.0–1.0) and `risk_level` ("Low", "Moderate", "High", "Very High").

### 3. Dynamic Evacuation Route Planning
* **`POST /route/evacuate`**
  * Input: `start_latitude`, `start_longitude`, `end_latitude`, `end_longitude`, `avoid_high_risk` (bool), `max_risk_threshold` (0.0–1.0), `include_alternative_routes` (bool), `gamma` (risk multiplier).
  * Output: Primary and alternative evacuation routes on real OSM road network with combined hazard risk scores:
    $$R_{\text{combined}} = 1.0 - (1.0 - P_{\text{wildfire}}) \times (1.0 - P_{\text{landslide}})$$

### 4. Accommodation & Homestay Recommendation
* **`POST /recommend/homestays`**
  * Input: `user_latitude`, `user_longitude`, `destination_latitude` (optional), `max_distance_km`, `emergency_shelters_only` (bool), `top_n` (int).
  * Output: Top N safe accommodations/shelters from OpenStreetMap ranked via Multi-Criteria Decision Analysis (MCDA) based on location safety, route safety, and proximity.

---

## Architecture & Data Acquisition Layer

```
backend/
├── data_acquisition/
│   ├── cache.py           # Local JSON file cache manager (data/cache/)
│   ├── road_network.py    # Real OpenStreetMap road network acquirer (Overpass API)
│   ├── accommodations.py  # Real OpenStreetMap accommodation & shelter POI acquirer
│   ├── weather.py         # Real-time Open-Meteo Weather API acquirer
│   └── terrain.py         # cKDTree spatial terrain lookup on repository dataset
├── main.py                # FastAPI endpoints & lifespan context
├── predictor.py           # WildfirePredictor & LandslidePredictor (DO NOT MODIFY)
├── route_planner.py       # Dynamic risk-weighted A* / Dijkstra route planning engine
├── homestay_recommender.py# Multi-criteria accommodation recommendation engine
├── schemas.py             # Pydantic input/output schemas
├── test_data_acquisition.py # Unit tests for data acquisition layer
├── test_route_planner.py    # Unit & regression tests for routing engine & API
└── test_homestay_recommender.py # Unit & regression tests for homestay engine & API
```

---

## Data Caching & Local Storage

* **Location:** `data/cache/`
* `osm_road_network_uttarakhand.json`: Cached OpenStreetMap road network for Uttarakhand.
* `osm_accommodations_uttarakhand.json`: Cached OpenStreetMap accommodation & shelter POIs.
* `weather_{lat}_{lon}.json`: Open-Meteo weather parameters cached per coordinate with 1-hour TTL.

---

## Running Backend & Unit Tests

### Start FastAPI Backend
```bash
uvicorn backend.main:app --reload --port 8000
```

### Run Test Suites
```bash
# 1. Data Acquisition Tests
python backend/test_data_acquisition.py

# 2. Evacuation Route Planner Tests
python backend/test_route_planner.py

# 3. Accommodation Recommender Tests
python backend/test_homestay_recommender.py
```
