"""
FastAPI backend for the Multi-Hazard Prediction System.

Endpoints:
    GET  /health
    POST /predict/wildfire
    POST /predict/landslide

Both models are loaded once at startup.
Neither model is retrained or modified at runtime.
"""

import logging
import sys
import urllib.request
import json
from contextlib import asynccontextmanager
from pathlib import Path

# Ensure backend directory is in sys.path for internal imports
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from auth import ensure_seed_admin, get_optional_current_user
from data_acquisition import (
    AccommodationAcquirer,
    RoadNetworkAcquirer,
    TerrainLookupEngine,
    WeatherAcquirer,
    fetch_environmental_data,
    is_within_india,
    is_within_uttarakhand,
)
from database import init_database, record_prediction_history, record_route_history
from homestay_recommender import HomestayRecommender
from predictor import LandslidePredictor, WildfirePredictor
from route_planner import RoutePlanner
from routers_admin import router as admin_router
from routers_auth_user import router as auth_user_router
from routers_sos import admin_sos_router, user_sos_router
from schemas import (
    EnvironmentalDataRequest,
    EnvironmentalDataResponse,
    EvacuationRouteResponse,
    HealthResponse,
    HomestayRequest,
    HomestayResponse,
    LandslideInput,
    LandslidePrediction,
    RouteRequest,
    WildfireInput,
    WildfirePrediction,
)



# ============================================================
# LOGGING
# ============================================================

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
)

logger = logging.getLogger(__name__)


# ============================================================
# MODEL PATHS
# ============================================================

PROJECT_ROOT = Path(__file__).resolve().parent.parent

WILDFIRE_MODEL_PATH = (
    PROJECT_ROOT
    / "models"
    / "wildfire"
    / "wildfire_random_forest.pkl"
)

LANDSLIDE_MODEL_PATH = (
    PROJECT_ROOT
    / "models"
    / "landslide"
    / "landslide_random_forest.pkl"
)

NATIONAL_WILDFIRE_MODEL_PATH = (
    PROJECT_ROOT
    / "models"
    / "india"
    / "wildfire"
    / "national_wildfire_rf.pkl"
)

NATIONAL_LANDSLIDE_MODEL_PATH = (
    PROJECT_ROOT
    / "models"
    / "india"
    / "landslide"
    / "national_landslide_rf.pkl"
)


# ============================================================
# GLOBAL PREDICTORS & ENGINES
# ============================================================

wildfire_predictor: WildfirePredictor | None = None
landslide_predictor: LandslidePredictor | None = None
terrain_lookup: TerrainLookupEngine | None = None
weather_acquirer: WeatherAcquirer | None = None
road_network_acquirer: RoadNetworkAcquirer | None = None
accommodation_acquirer: AccommodationAcquirer | None = None
route_planner: RoutePlanner | None = None
homestay_recommender: HomestayRecommender | None = None


# ============================================================
# LIFESPAN
# ============================================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load pre-trained models and data engines once when the API starts."""

    global wildfire_predictor
    global landslide_predictor
    global terrain_lookup
    global weather_acquirer
    global road_network_acquirer
    global accommodation_acquirer
    global route_planner
    global homestay_recommender

    logger.info("=" * 70)
    logger.info("Multi-Hazard Prediction & Evacuation API starting")
    logger.info("=" * 70)

    init_database()
    ensure_seed_admin()

    # --------------------------------------------------------
    # Wildfire (Prefer India-Wide National Model)
    # --------------------------------------------------------

    active_wf_path = (
        NATIONAL_WILDFIRE_MODEL_PATH
        if NATIONAL_WILDFIRE_MODEL_PATH.exists()
        else WILDFIRE_MODEL_PATH
    )
    logger.info("Wildfire model path: %s", active_wf_path)

    try:
        wildfire_predictor = WildfirePredictor(
            model_path=active_wf_path
        )

        logger.info(
            "Wildfire model loaded successfully: %s",
            wildfire_predictor.model_type,
        )

    except Exception as exc:
        logger.error(
            "Failed to load wildfire model: %s",
            exc,
        )

        wildfire_predictor = None

    # --------------------------------------------------------
    # Landslide (Prefer India-Wide National Model)
    # --------------------------------------------------------

    active_ls_path = (
        NATIONAL_LANDSLIDE_MODEL_PATH
        if NATIONAL_LANDSLIDE_MODEL_PATH.exists()
        else LANDSLIDE_MODEL_PATH
    )
    logger.info("Landslide model path: %s", active_ls_path)

    try:
        landslide_predictor = LandslidePredictor(
            model_path=active_ls_path
        )

        logger.info(
            "Landslide model loaded successfully: %s",
            landslide_predictor.model_type,
        )

    except Exception as exc:
        logger.error(
            "Failed to load landslide model: %s",
            exc,
        )

        landslide_predictor = None

    # --------------------------------------------------------
    # Data Acquisition Engines, Route Planner & Homestay Recommender
    # --------------------------------------------------------
    try:
        terrain_lookup = TerrainLookupEngine()
        weather_acquirer = WeatherAcquirer()
        road_network_acquirer = RoadNetworkAcquirer()
        accommodation_acquirer = AccommodationAcquirer()

        if wildfire_predictor and landslide_predictor:
            route_planner = RoutePlanner(
                road_network_acquirer=road_network_acquirer,
                terrain_lookup=terrain_lookup,
                weather_acquirer=weather_acquirer,
                wildfire_predictor=wildfire_predictor,
                landslide_predictor=landslide_predictor,
            )
            route_planner.load_network_graph()

            homestay_recommender = HomestayRecommender(
                accommodation_acquirer=accommodation_acquirer,
                terrain_lookup=terrain_lookup,
                weather_acquirer=weather_acquirer,
                wildfire_predictor=wildfire_predictor,
                landslide_predictor=landslide_predictor,
                route_planner=route_planner,
            )
            homestay_recommender.load_accommodations()
            logger.info("HomestayRecommender engine initialized successfully.")
    except Exception as exc:
        logger.error("Failed to initialize engines: %s", exc, exc_info=True)
        homestay_recommender = None


    logger.info("=" * 70)
    logger.info("Model & Engine loading complete")
    logger.info("=" * 70)

    yield

    logger.info("Multi-Hazard Prediction & Evacuation API shutting down")



# ============================================================
# FASTAPI APPLICATION
# ============================================================

app = FastAPI(
    title="HazardAI – India-Wide Disaster Intelligence & Evacuation API",
    description=(
        "Inference backend for HazardAI: India-Wide Disaster Intelligence & Evacuation System. "
        "Provides wildfire and landslide hazard prediction, India-wide road routing via OSRM, "
        "geocoding via Nominatim, and safe shelter recommendations."
    ),
    version="3.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(auth_user_router)
app.include_router(admin_router)
app.include_router(user_sos_router)
app.include_router(admin_sos_router)


# ============================================================
# GET /health
# ============================================================

@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["Health"],
)
def health() -> HealthResponse:
    """Return the loading status of both hazard models."""

    wildfire_loaded = (
        wildfire_predictor is not None
        and wildfire_predictor.is_loaded
    )

    landslide_loaded = (
        landslide_predictor is not None
        and landslide_predictor.is_loaded
    )

    return HealthResponse(
        status=(
            "ok"
            if wildfire_loaded and landslide_loaded
            else "degraded"
        ),
        wildfire_model_loaded=wildfire_loaded,
        landslide_model_loaded=landslide_loaded,
        wildfire_model_type=(
            wildfire_predictor.model_type
            if wildfire_loaded
            else "Unknown"
        ),
        landslide_model_type=(
            landslide_predictor.model_type
            if landslide_loaded
            else "Unknown"
        ),
    )


# ============================================================
# POST /predict/wildfire
# ============================================================

@app.post(
    "/predict/wildfire",
    response_model=WildfirePrediction,
    tags=["Prediction"],
)
def predict_wildfire(
    input_data: WildfireInput,
    current_user: dict | None = Depends(get_optional_current_user),
) -> WildfirePrediction:

    if (
        wildfire_predictor is None
        or not wildfire_predictor.is_loaded
    ):
        raise HTTPException(
            status_code=503,
            detail="Wildfire model is not loaded.",
        )

    try:
        probability, risk_level = wildfire_predictor.predict(
            input_data.model_dump()
        )
        in_domain = is_within_india(input_data.latitude, input_data.longitude)
        warning_msg = (
            None
            if in_domain
            else (
                "Coordinates are outside the Indian geographical boundary (6.0°N–38.0°N, 68.0°E–98.0°E). "
                "This prediction is an extrapolation outside India."
            )
        )

        record_prediction_history(
            hazard_type="wildfire",
            latitude=input_data.latitude,
            longitude=input_data.longitude,
            probability=round(probability, 5),
            risk_level=risk_level,
            input_params=input_data.model_dump(),
            within_validated_domain=in_domain,
            user_id=current_user["id"] if current_user else None,
        )

        return WildfirePrediction(
            fire_probability=round(probability, 5),
            risk_level=risk_level,
            model_version="RandomForestClassifier v1.0.0-national (All India)",
            within_validated_domain=in_domain,
            geographical_scope=(
                "All India (National Random Forest Model)"
                if in_domain
                else "Outside India (Extrapolated / Unvalidated)"
            ),
            warning=warning_msg,
        )

    except Exception as exc:
        logger.error(
            "Wildfire prediction error: %s",
            exc,
            exc_info=True,
        )

        raise HTTPException(
            status_code=500,
            detail=f"Wildfire prediction failed: {exc}",
        )


# ============================================================
# POST /predict/landslide
# ============================================================

@app.post(
    "/predict/landslide",
    response_model=LandslidePrediction,
    tags=["Prediction"],
)
def predict_landslide(
    input_data: LandslideInput,
    current_user: dict | None = Depends(get_optional_current_user),
) -> LandslidePrediction:

    if (
        landslide_predictor is None
        or not landslide_predictor.is_loaded
    ):
        raise HTTPException(
            status_code=503,
            detail="Landslide model is not loaded.",
        )

    try:
        probability, risk_level = landslide_predictor.predict(
            input_data.model_dump()
        )
        in_domain = is_within_india(input_data.latitude, input_data.longitude)
        warning_msg = (
            None
            if in_domain
            else (
                "Coordinates are outside the Indian geographical boundary (6.0°N–38.0°N, 68.0°E–98.0°E). "
                "This prediction is an extrapolation outside India."
            )
        )

        record_prediction_history(
            hazard_type="landslide",
            latitude=input_data.latitude,
            longitude=input_data.longitude,
            probability=round(probability, 5),
            risk_level=risk_level,
            input_params=input_data.model_dump(),
            within_validated_domain=in_domain,
            user_id=current_user["id"] if current_user else None,
        )

        return LandslidePrediction(
            landslide_probability=round(probability, 5),
            risk_level=risk_level,
            model_version="RandomForestClassifier v1.0.0-national (All India)",
            within_validated_domain=in_domain,
            geographical_scope=(
                "All India (National Random Forest Model)"
                if in_domain
                else "Outside India (Extrapolated / Unvalidated)"
            ),
            warning=warning_msg,
        )

    except Exception as exc:
        logger.error(
            "Landslide prediction error: %s",
            exc,
            exc_info=True,
        )

        raise HTTPException(
            status_code=500,
            detail=f"Landslide prediction failed: {exc}",
        )


# ============================================================
# POST /environmental-data
# ============================================================

@app.post(
    "/environmental-data",
    response_model=EnvironmentalDataResponse,
    tags=["Environmental Data"],
    summary="Fetch real-time terrain, rainfall, weather, and location metadata for any point in India",
)
def get_environmental_data(
    request: EnvironmentalDataRequest,
) -> EnvironmentalDataResponse:
    """
    Centralized environmental data service:
    - Elevation & DEM-derived Slope/Aspect (Open-Meteo Copernicus DEM 3x3 stencil)
    - Trailing 24h Rainfall & current Weather (Open-Meteo Forecast API)
    - Place identification (OpenStreetMap Nominatim)
    """
    if not is_within_india(request.latitude, request.longitude):
        raise HTTPException(
            status_code=422,
            detail=(
                f"Coordinates ({request.latitude:.6f}, {request.longitude:.6f}) are outside "
                "the Indian geographical boundary (6.0°N–38.0°N, 68.0°E–98.0°E)."
            ),
        )

    try:
        result = fetch_environmental_data(
            latitude=request.latitude,
            longitude=request.longitude,
            hazard_type=request.hazard_type,
        )
        return EnvironmentalDataResponse(**result)
    except Exception as exc:
        logger.error("Environmental data fetch error: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Environmental data retrieval failed: {exc}",
        )


# ============================================================
# POST /route, /route/alternatives, /route/safe, /route/evacuate, /route/calculate
# ============================================================

@app.post(
    "/route",
    response_model=EvacuationRouteResponse,
    tags=["Evacuation Routing"],
    summary="Calculate India-wide road navigation route with optional hazard weighting",
)
@app.post(
    "/route/alternatives",
    response_model=EvacuationRouteResponse,
    tags=["Evacuation Routing"],
    summary="Calculate India-wide route with multiple distinct corridor alternatives",
)
@app.post(
    "/route/evacuate",
    response_model=EvacuationRouteResponse,
    tags=["Evacuation Routing"],
)
@app.post(
    "/route/calculate",
    response_model=EvacuationRouteResponse,
    tags=["Evacuation Routing"],
)
def evacuate_route(
    request: RouteRequest,
    current_user: dict | None = Depends(get_optional_current_user),
) -> EvacuationRouteResponse:
    """Calculate Google Maps-style road navigation & risk-aware evacuation route avoiding hazards."""

    global route_planner

    if route_planner is None or not route_planner.is_initialized:
        # Fallback initialization on demand if lifespan deferred
        if (
            wildfire_predictor is not None
            and wildfire_predictor.is_loaded
            and landslide_predictor is not None
            and landslide_predictor.is_loaded
        ):
            try:
                t_engine = terrain_lookup or TerrainLookupEngine()
                w_engine = weather_acquirer or WeatherAcquirer()
                r_engine = road_network_acquirer or RoadNetworkAcquirer()

                route_planner = RoutePlanner(
                    road_network_acquirer=r_engine,
                    terrain_lookup=t_engine,
                    weather_acquirer=w_engine,
                    wildfire_predictor=wildfire_predictor,
                    landslide_predictor=landslide_predictor,
                )
                route_planner.load_network_graph()
            except Exception as exc:
                logger.error("Dynamic initialization of RoutePlanner failed: %s", exc)

        if route_planner is None or not route_planner.is_initialized:
            raise HTTPException(
                status_code=503,
                detail="Evacuation route planning engine is unavailable or hazard models not loaded.",
            )

    try:
        response = route_planner.plan_evacuation_route(request)
        pr = response.primary_route
        record_route_history(
            start_latitude=request.start_latitude,
            start_longitude=request.start_longitude,
            end_latitude=request.end_latitude,
            end_longitude=request.end_longitude,
            status=response.status,
            user_id=current_user["id"] if current_user else None,
            route_name=pr.route_name if pr else None,
            distance_km=pr.total_distance_km if pr else None,
            duration_minutes=pr.estimated_time_minutes if pr else None,
            overall_hazard_risk=pr.overall_hazard_risk if pr else None,
            overall_risk_level=pr.overall_risk_level if pr else None,
            routing_provider=response.routing_provider,
            alternatives_count=len(response.alternative_routes),
        )
        return response

    except Exception as exc:
        logger.error("Evacuation routing error: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Evacuation route planning failed: {exc}",
        )


@app.post(
    "/route/safe",
    response_model=EvacuationRouteResponse,
    tags=["Evacuation Routing"],
    summary="Calculate safest hazard-avoiding route across road network",
)
def safe_route(
    request: RouteRequest,
    current_user: dict | None = Depends(get_optional_current_user),
) -> EvacuationRouteResponse:
    """Enforce strict hazard avoidance and calculate safest accessible route."""
    request.avoid_high_risk = True
    return evacuate_route(request, current_user=current_user)


# ============================================================
# POST /recommend/homestays
# ============================================================

@app.post(
    "/recommend/homestays",
    response_model=HomestayResponse,
    tags=["Accommodation Recommendation"],
)
def recommend_homestays(
    request: HomestayRequest,
) -> HomestayResponse:
    """Recommend top-N safe accommodations and shelters based on hazard risk and route safety."""

    global homestay_recommender

    if homestay_recommender is None or not homestay_recommender.is_initialized:
        # Fallback initialization on demand
        if (
            wildfire_predictor is not None
            and wildfire_predictor.is_loaded
            and landslide_predictor is not None
            and landslide_predictor.is_loaded
        ):
            try:
                t_engine = terrain_lookup or TerrainLookupEngine()
                w_engine = weather_acquirer or WeatherAcquirer()
                r_engine = road_network_acquirer or RoadNetworkAcquirer()
                a_engine = accommodation_acquirer or AccommodationAcquirer()

                rp_engine = route_planner
                if rp_engine is None or not rp_engine.is_initialized:
                    rp_engine = RoutePlanner(
                        road_network_acquirer=r_engine,
                        terrain_lookup=t_engine,
                        weather_acquirer=w_engine,
                        wildfire_predictor=wildfire_predictor,
                        landslide_predictor=landslide_predictor,
                    )
                    rp_engine.load_network_graph()

                homestay_recommender = HomestayRecommender(
                    accommodation_acquirer=a_engine,
                    terrain_lookup=t_engine,
                    weather_acquirer=w_engine,
                    wildfire_predictor=wildfire_predictor,
                    landslide_predictor=landslide_predictor,
                    route_planner=rp_engine,
                )
                homestay_recommender.load_accommodations()
            except Exception as exc:
                logger.error("Dynamic initialization of HomestayRecommender failed: %s", exc)

        if homestay_recommender is None or not homestay_recommender.is_initialized:
            raise HTTPException(
                status_code=503,
                detail="Homestay recommendation engine is unavailable or hazard models not loaded.",
            )

    try:
        response = homestay_recommender.recommend_homestays(request)
        return response

    except Exception as exc:
        logger.error("Homestay recommendation error: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Homestay recommendation failed: {exc}",
        )


# ============================================================
# GET /geocode  – Nominatim forward/reverse geocoding
# ============================================================

@app.get(
    "/geocode",
    tags=["Geocoding"],
    summary="Forward geocode a place name or reverse geocode coordinates",
)
def geocode(
    q: str | None = Query(None, description="Place name or address to search (forward geocode)"),
    lat: float | None = Query(None, description="Latitude for reverse geocode"),
    lon: float | None = Query(None, description="Longitude for reverse geocode"),
    limit: int = Query(5, ge=1, le=10, description="Max results for forward geocode"),
):
    """
    Geocode using the Nominatim OSM geocoder, restricted to India.

    - Forward geocode: provide `q` (place name / address).
    - Reverse geocode: provide `lat` and `lon`.

    Returns a list of matching places with display name, lat, lon, bounding box.
    """
    headers = {
        "User-Agent": "HazardAI-India-EvacuationPlatform/3.0 (India-Wide Multi-Hazard Routing)",
        "Accept": "application/json",
        "Accept-Language": "en",
    }

    try:
        if q:
            # Forward geocode, country-code restricted to India
            encoded_q = urllib.request.quote(q)
            url = (
                f"https://nominatim.openstreetmap.org/search"
                f"?q={encoded_q}&format=json&limit={limit}&countrycodes=in"
                f"&addressdetails=1"
            )
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=8) as resp:
                raw = json.loads(resp.read().decode("utf-8"))

            results = [
                {
                    "place_id": str(item.get("place_id", "")),
                    "display_name": item.get("display_name", ""),
                    "lat": float(item["lat"]),
                    "lon": float(item["lon"]),
                    "type": item.get("type", ""),
                    "importance": item.get("importance", 0.0),
                    "boundingbox": item.get("boundingbox", []),
                    "state": (item.get("address") or {}).get("state"),
                    "locality": (
                        (item.get("address") or {}).get("city")
                        or (item.get("address") or {}).get("town")
                        or (item.get("address") or {}).get("village")
                        or (item.get("address") or {}).get("state_district")
                    ),
                }
                for item in raw
            ]
            return {"status": "ok", "query": q, "results": results}

        elif lat is not None and lon is not None:
            # Reverse geocode
            url = (
                f"https://nominatim.openstreetmap.org/reverse"
                f"?lat={lat}&lon={lon}&format=json&addressdetails=1"
            )
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=8) as resp:
                raw = json.loads(resp.read().decode("utf-8"))

            if "error" in raw:
                return {"status": "not_found", "results": []}

            addr = raw.get("address") or {}
            return {
                "status": "ok",
                "results": [
                    {
                        "place_id": str(raw.get("place_id", "")),
                        "display_name": raw.get("display_name", ""),
                        "lat": float(raw.get("lat", lat)),
                        "lon": float(raw.get("lon", lon)),
                        "type": raw.get("type", ""),
                        "importance": 1.0,
                        "boundingbox": raw.get("boundingbox", []),
                        "state": addr.get("state"),
                        "locality": (
                            addr.get("city")
                            or addr.get("town")
                            or addr.get("village")
                            or addr.get("suburb")
                            or addr.get("state_district")
                        ),
                        "country_code": addr.get("country_code"),
                    }
                ],
            }

        else:
            raise HTTPException(
                status_code=422,
                detail="Provide either 'q' (place name) or both 'lat' and 'lon' for reverse geocoding.",
            )

    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Geocoding error: %s", exc, exc_info=True)
        raise HTTPException(status_code=503, detail=f"Geocoding service unavailable: {exc}")


# ============================================================
# GET /coverage  – System coverage info
# ============================================================

@app.get(
    "/coverage",
    tags=["Coverage"],
    summary="Return routing and hazard coverage information",
)
def coverage():
    """Return information about routing coverage and hazard model scope."""
    wildfire_loaded = wildfire_predictor is not None and wildfire_predictor.is_loaded
    landslide_loaded = landslide_predictor is not None and landslide_predictor.is_loaded
    routing_ready = route_planner is not None and route_planner.is_initialized

    return {
        "routing": {
            "engine": "OpenStreetMap Road Network (OSRM Public Engine)",
            "coverage": "India-wide (all states and union territories)",
            "supported_road_types": [
                "motorway", "trunk", "primary", "secondary",
                "tertiary", "residential", "unclassified",
            ],
            "features": [
                "Turn-by-turn navigation",
                "Alternative routes",
                "Real road geometry (no straight-line fallback)",
                "Inter-state long-distance routing",
                "Coordinate snapping to nearest road",
            ],
            "ready": routing_ready,
        },
        "hazard_prediction": {
            "wildfire": {
                "model": "RandomForestClassifier (v1.0.0-national)",
                "training_scope": "All India Forest & Agro-Ecological Zones",
                "coverage_note": (
                    "India-wide wildfire prediction trained on national forest and agro-ecological zones."
                ),
                "loaded": wildfire_loaded,
            },
            "landslide": {
                "model": "RandomForestClassifier (v1.0.0-national)",
                "training_scope": "All India (Himalayan Belt, Western Ghats, Eastern Ghats, Coastal/Plateau Zones)",
                "coverage_note": (
                    "India-wide landslide prediction validated across Indian states using Spatial Group-KFold."
                ),
                "loaded": landslide_loaded,
            },
        },
        "geocoding": {
            "provider": "OpenStreetMap Nominatim",
            "coverage": "India-wide (all cities, towns, villages, states, districts)",
            "features": ["Forward geocoding", "Reverse geocoding", "Autocomplete-ready search"],
        },
        "geographic_scope": "India",
        "version": "3.0.0",
    }


