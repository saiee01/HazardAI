"""
Accommodation & Homestay Recommendation Engine.

Reuses:
- Real OSM accommodation/shelter POIs from data_acquisition.accommodations
- Terrain lookup from data_acquisition.terrain
- Live weather from data_acquisition.weather
- Pre-trained WildfirePredictor & LandslidePredictor
- Dynamic Evacuation RoutePlanner engine

STRICT NON-FABRICATION RULE:
- Commercial fields (price, user rating, real-time availability) are explicitly set to None.
- Uses Multi-Criteria Decision Analysis (MCDA) based on location safety, route safety, and proximity.
"""

import math
import logging
from typing import Any

from data_acquisition import (
    AccommodationAcquirer,
    TerrainLookupEngine,
    WeatherAcquirer,
)
from data_acquisition.environmental import (
    fetch_terrain_metrics,
    fetch_meteorological_data,
)
from database import get_db_connection
from predictor import LandslidePredictor, WildfirePredictor, classify_risk
from route_planner import RoutePlanner
from schemas import (
    HomestayRecommendation,
    HomestayRequest,
    HomestayResponse,
    RouteRequest,
)

logger = logging.getLogger(__name__)


def haversine_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great circle distance between two points in kilometers."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)

    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return r * c


class HomestayRecommenderError(Exception):
    """Raised when recommendation engine encounters a fatal error."""
    pass


class HomestayRecommender:
    """Engine for scoring and recommending safe accommodations and shelters."""

    def __init__(
        self,
        accommodation_acquirer: AccommodationAcquirer,
        terrain_lookup: TerrainLookupEngine,
        weather_acquirer: WeatherAcquirer,
        wildfire_predictor: WildfirePredictor,
        landslide_predictor: LandslidePredictor,
        route_planner: RoutePlanner,
    ):
        self.accommodation_acquirer = accommodation_acquirer
        self.terrain_lookup = terrain_lookup
        self.weather_acquirer = weather_acquirer
        self.wildfire_predictor = wildfire_predictor
        self.landslide_predictor = landslide_predictor
        self.route_planner = route_planner

        self.accommodations: list[dict[str, Any]] = []
        self.is_initialized = False

    def load_accommodations(self, force_refresh: bool = False) -> None:
        """Load real OSM accommodation and shelter POIs."""
        logger.info("Loading OSM accommodations for HomestayRecommender...")
        self.accommodations = self.accommodation_acquirer.fetch_accommodations(force_refresh=force_refresh)
        self.is_initialized = True
        logger.info("HomestayRecommender loaded %d POIs.", len(self.accommodations))

    def evaluate_location_hazard(self, lat: float, lon: float) -> dict[str, Any]:
        """Evaluate wildfire and landslide hazard risk at any Indian location."""
        terrain = self.terrain_lookup.get_terrain_features(lat, lon)
        if terrain is None:
            try:
                terrain = fetch_terrain_metrics(lat, lon)
            except Exception as exc:
                logger.warning("Copernicus DEM terrain fetch failed at (%.4f, %.4f): %s", lat, lon, exc)
                terrain = None

        if terrain is None:
            return {
                "wildfire_risk": None,
                "landslide_risk": None,
                "combined_risk": None,
                "risk_level": "Unavailable",
            }

        try:
            weather = self.weather_acquirer.fetch_weather(lat, lon)
        except Exception as exc:
            logger.warning("WeatherAcquirer failed at (%.4f, %.4f): %s. Trying environmental service.", lat, lon, exc)
            try:
                weather = fetch_meteorological_data(lat, lon)
            except Exception as exc2:
                logger.warning("Environmental weather fetch failed at (%.4f, %.4f): %s", lat, lon, exc2)
                return {
                    "wildfire_risk": None,
                    "landslide_risk": None,
                    "combined_risk": None,
                    "risk_level": "Unavailable",
                }

        wf_input = {
            "latitude": lat,
            "longitude": lon,
            "rainfall": weather["rainfall"],
            "elevation": terrain["elevation"],
            "slope": terrain["slope"],
            "aspect": terrain["aspect"],
            "temperature": weather["temperature"],
            "humidity": weather["humidity"],
            "wind_speed": weather["wind_speed"],
            "wind_direction": weather["wind_direction"],
        }

        ls_input = {
            "latitude": lat,
            "longitude": lon,
            "rainfall": weather["rainfall"],
            "elevation": terrain["elevation"],
            "slope": terrain["slope"],
            "aspect": terrain["aspect"],
        }

        wf_prob, _ = self.wildfire_predictor.predict(wf_input)
        ls_prob, _ = self.landslide_predictor.predict(ls_input)

        combined_risk = 1.0 - (1.0 - wf_prob) * (1.0 - ls_prob)
        combined_risk = round(float(combined_risk), 5)
        risk_level = classify_risk(combined_risk)

        return {
            "wildfire_risk": round(float(wf_prob), 5),
            "landslide_risk": round(float(ls_prob), 5),
            "combined_risk": combined_risk,
            "risk_level": risk_level,
        }

    def recommend_homestays(self, request: HomestayRequest) -> HomestayResponse:
        """
        Recommend top-N safe accommodations/shelters using Multi-Criteria Decision Analysis (MCDA).
        """
        if not self.is_initialized or not self.accommodations:
            self.load_accommodations()

        user_lat = request.user_latitude
        user_lon = request.user_longitude

        # Reference center for distance filtering (destination or user position)
        ref_lat = request.destination_latitude if request.destination_latitude is not None else user_lat
        ref_lon = request.destination_longitude if request.destination_longitude is not None else user_lon

        candidates: list[dict[str, Any]] = []
        pool_by_id: dict[str, dict[str, Any]] = {}

        for acc in self.accommodations:
            pool_by_id[str(acc.get("osm_id"))] = acc

        # Fetch dynamic India-wide OSM shelters/accommodations around reference point
        if hasattr(self.accommodation_acquirer, "fetch_accommodations_around"):
            try:
                regional_pois = self.accommodation_acquirer.fetch_accommodations_around(
                    ref_lat, ref_lon, request.max_distance_km
                )
                for acc in regional_pois:
                    pool_by_id[str(acc.get("osm_id"))] = acc
            except Exception as exc:
                logger.warning("Regional shelter lookup failed at (%.4f, %.4f): %s", ref_lat, ref_lon, exc)

        # Include verified active safe zones from SQLite database
        try:
            with get_db_connection() as conn:
                rows = conn.execute(
                    "SELECT id, name, state, facility_type, latitude, longitude, capacity, contact_phone "
                    "FROM safe_zones WHERE is_active = 1"
                ).fetchall()
                for row in rows:
                    sz_id = f"safezone/{row['id']}"
                    pool_by_id[sz_id] = {
                        "osm_id": sz_id,
                        "name": row["name"],
                        "latitude": float(row["latitude"]),
                        "longitude": float(row["longitude"]),
                        "facility_type": row["facility_type"] or "emergency_shelter",
                        "is_emergency_shelter": True,
                        "contact_phone": row["contact_phone"],
                        "osm_tags": {"state_name": row["state"] or "", "source": "HazardAI Verified Safe Zone"},
                        "price_per_night_inr": None,
                        "rating": None,
                        "capacity_beds": row["capacity"],
                        "realtime_availability": None,
                    }
        except Exception as exc:
            logger.warning("Failed to load DB safe_zones: %s", exc)

        # 1. Filter candidates by distance and shelter type
        for acc in pool_by_id.values():
            acc_lat = acc["latitude"]
            acc_lon = acc["longitude"]
            dist_km = haversine_distance_km(ref_lat, ref_lon, acc_lat, acc_lon)

            if dist_km > request.max_distance_km:
                continue

            if request.emergency_shelters_only and not acc.get("is_emergency_shelter", False):
                continue

            candidates.append({
                "poi": acc,
                "dist_km": dist_km,
            })

        # Sort by distance and cap to closest 12 candidates for fast MCDA + routing evaluation
        candidates.sort(key=lambda c: c["dist_km"])
        candidates = candidates[: max(request.top_n * 3, 12)]

        if not candidates:
            return HomestayResponse(
                status="no_candidates_found",
                total_found=0,
                recommendations=[],
            )

        scored_recommendations: list[HomestayRecommendation] = []

        # 2. Evaluate each candidate
        for item in candidates:
            acc = item["poi"]
            dist_user_km = round(haversine_distance_km(user_lat, user_lon, acc["latitude"], acc["longitude"]), 2)

            # Location Hazard Assessment
            hazard = self.evaluate_location_hazard(acc["latitude"], acc["longitude"])
            comb_risk = hazard.get("combined_risk")

            # Route Evacuation Assessment via RoutePlanner
            route_req = RouteRequest(
                start_latitude=user_lat,
                start_longitude=user_lon,
                end_latitude=acc["latitude"],
                end_longitude=acc["longitude"],
                avoid_high_risk=True,
                include_alternative_routes=False,
            )

            try:
                route_res = self.route_planner.plan_evacuation_route(route_req)
                if route_res.status == "success" and route_res.primary_route is not None:
                    route_dist_km = route_res.primary_route.total_distance_km
                    route_risk = route_res.primary_route.overall_hazard_risk
                    route_status = "route_available"
                else:
                    route_dist_km = None
                    route_risk = 1.0  # High penalty for blocked/unavailable route
                    route_status = route_res.status
            except Exception as exc:
                logger.warning("Routing failed for candidate %s: %s", acc.get("osm_id"), exc)
                route_dist_km = None
                route_risk = 1.0
                route_status = "route_failed"

            # 3. Compute Multi-Criteria Recommendation Score (0 to 100)
            # Component 1: Location Safety (1 - location_hazard_risk)
            s_loc = (1.0 - comb_risk) if comb_risk is not None else 0.5

            # Component 2: Route Safety (1 - route_hazard_risk)
            s_route = (1.0 - route_risk) if route_risk is not None else 0.0

            # Component 3: Spatial Proximity (1 - dist / max_dist)
            s_prox = max(0.0, 1.0 - (dist_user_km / request.max_distance_km))

            # Composite Score formula
            raw_score = (
                request.w_location_safety * s_loc +
                request.w_route_safety * s_route +
                request.w_proximity * s_prox
            )
            score_100 = round(raw_score * 100.0, 2)

            # Generate explanation
            explanation = (
                f"Location hazard risk: {hazard['risk_level']} ({comb_risk if comb_risk is not None else 'N/A'}). "
                f"Evacuation route status: {route_status}. "
                f"Distance from origin: {dist_user_km} km."
            )

            rec = HomestayRecommendation(
                osm_id=acc["osm_id"],
                name=acc.get("name"),
                facility_type=acc.get("facility_type", "accommodation"),
                is_emergency_shelter=acc.get("is_emergency_shelter", False),
                latitude=acc["latitude"],
                longitude=acc["longitude"],
                distance_from_user_km=dist_user_km,
                contact_phone=acc.get("contact_phone"),
                osm_tags=acc.get("osm_tags", {}),
                wildfire_risk=hazard["wildfire_risk"],
                landslide_risk=hazard["landslide_risk"],
                combined_risk=comb_risk,
                risk_level=hazard["risk_level"],
                route_distance_km=route_dist_km,
                route_hazard_risk=route_risk if route_status == "route_available" else None,
                route_status=route_status,
                recommendation_score=score_100,
                explanation=explanation,
                # Explicitly unavailable commercial fields
                price_per_night_inr=None,
                rating=None,
                capacity_beds=acc.get("capacity_beds"),
                realtime_availability=None,
            )
            scored_recommendations.append(rec)

        # 4. Sort deterministically by recommendation score descending
        scored_recommendations.sort(key=lambda r: r.recommendation_score, reverse=True)

        # 5. Return top N recommendations
        top_recs = scored_recommendations[: request.top_n]

        return HomestayResponse(
            status="success",
            total_found=len(scored_recommendations),
            recommendations=top_recs,
        )
