"""
OpenStreetMap Accommodation & Shelter POI Data Acquisition Component.

Queries real tourism accommodation and emergency shelter POIs for Uttarakhand via Overpass API.

Preserves real OSM IDs, names, coordinates, facility types, and contact tags.

STRICT NON-FABRICATION RULE:
- Unavailable fields (price, user ratings, real-time room availability) are set to None.
- Does NOT invent fictional listings or fake ratings/prices.
- Caches downloaded POI data locally in data/cache/osm_accommodations_uttarakhand.json.
"""

import logging
import math
from typing import Any
import httpx

from .cache import get_cached_data, save_cached_data

logger = logging.getLogger(__name__)

OVERPASS_API_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

UTTARAKHAND_BBOX = [28.70, 77.50, 31.50, 81.00]
CACHE_KEY = "osm_accommodations_uttarakhand"


class AccommodationAcquisitionError(Exception):
    """Raised when accommodation data acquisition fails."""
    pass


class AccommodationAcquirer:
    """Acquires real OSM accommodation and emergency shelter POIs for Uttarakhand."""

    def __init__(self, timeout: float = 30.0):
        self.timeout = timeout

    def build_overpass_query(self, bbox: list[float] = UTTARAKHAND_BBOX, limit: int | None = None) -> str:
        """Construct Overpass QL query for tourism accommodations and emergency shelters."""
        s, w, n, e = bbox
        out_clause = f"out center body {limit};" if limit else "out center body;"
        return f"""
        [out:json][timeout:30];
        (
          node["tourism"~"homestay|guest_house|hostel|hotel|chalet|alpine_hut"]({s},{w},{n},{e});
          way["tourism"~"homestay|guest_house|hostel|hotel|chalet|alpine_hut"]({s},{w},{n},{e});
          node["amenity"~"shelter|hospital|community_centre|social_facility"]({s},{w},{n},{e});
          way["amenity"~"shelter|hospital|community_centre|social_facility"]({s},{w},{n},{e});
          node["emergency"~"shelter|assembly_point"]({s},{w},{n},{e});
          way["emergency"~"shelter|assembly_point"]({s},{w},{n},{e});
        );
        {out_clause}
        """

    def parse_overpass_response(self, data: dict[str, Any]) -> list[dict[str, Any]]:
        """
        Parse Overpass API response into accommodation records.

        Preserves:
        - OSM ID
        - Name (None if missing in OSM)
        - Latitude & Longitude
        - Facility Type
        - Emergency Shelter flag
        - Contact phone (None if missing in OSM)

        Explicitly sets unavailable commercial fields (price, rating, availability) to None.
        """
        elements = data.get("elements", [])
        accommodations = []

        for elem in elements:
            elem_type = elem.get("type", "node")
            elem_id = elem.get("id")
            osm_id = f"{elem_type}/{elem_id}"

            # Coordinates
            lat = elem.get("lat")
            lon = elem.get("lon")

            # Center coordinates for ways
            if lat is None or lon is None:
                center = elem.get("center", {})
                lat = center.get("lat")
                lon = center.get("lon")

            if lat is None or lon is None:
                continue

            tags = elem.get("tags", {})
            name = tags.get("name")
            tourism_val = tags.get("tourism")
            amenity_val = tags.get("amenity")
            emergency_val = tags.get("emergency")
            shelter_type = tags.get("shelter_type")

            # Determine facility category
            is_emergency_shelter = (
                amenity_val in {"shelter", "hospital", "community_centre", "social_facility"}
                or emergency_val in {"shelter", "assembly_point"}
                or shelter_type is not None
                or "shelter" in str(name or "").lower()
            )

            if amenity_val in {"hospital", "community_centre", "social_facility"}:
                facility_type = amenity_val
            elif is_emergency_shelter:
                facility_type = "emergency_shelter"
            elif tourism_val:
                facility_type = tourism_val
            else:
                facility_type = "accommodation"

            if not name:
                if is_emergency_shelter:
                    name = f"{facility_type.replace('_', ' ').title()} ({osm_id})"
                else:
                    continue

            # Contact information
            contact_phone = tags.get("phone") or tags.get("contact:phone") or tags.get("contact:mobile")

            # Bed capacity parsing if explicitly tagged
            capacity_beds = None
            if "capacity" in tags:
                try:
                    capacity_beds = int("".join(c for c in tags["capacity"] if c.isdigit()))
                except ValueError:
                    capacity_beds = None

            record = {
                "osm_id": osm_id,
                "name": name,
                "latitude": float(lat),
                "longitude": float(lon),
                "facility_type": facility_type,
                "is_emergency_shelter": is_emergency_shelter,
                "contact_phone": contact_phone,
                "osm_tags": tags,
                # Explicitly unavailable fields set to None (NOT fabricated)
                "price_per_night_inr": None,
                "rating": None,
                "capacity_beds": capacity_beds,
                "realtime_availability": None,
            }
            accommodations.append(record)

        logger.info("Parsed %d accommodation/shelter POIs from OSM response.", len(accommodations))
        return accommodations

    def fetch_accommodations(self, force_refresh: bool = False) -> list[dict[str, Any]]:
        """
        Fetch real OSM accommodation/shelter POIs for Uttarakhand.

        Checks local cache first unless force_refresh is True.
        """
        if not force_refresh:
            cached = get_cached_data(CACHE_KEY)
            if cached is not None and isinstance(cached, list) and len(cached) > 0:
                logger.info("Loaded %d accommodations from local cache.", len(cached))
                return cached

        query = self.build_overpass_query()

        headers = {"User-Agent": "MultiHazardEvacuationSystem/2.0 (Uttarakhand Hazard System)"}
        for url in OVERPASS_API_URLS:
            try:
                logger.info("Requesting OSM accommodations from Overpass API: %s", url)
                with httpx.Client(timeout=self.timeout, headers=headers) as client:
                    response = client.post(url, data={"data": query})
                    response.raise_for_status()
                    raw_data = response.json()


                parsed = self.parse_overpass_response(raw_data)
                save_cached_data(CACHE_KEY, parsed)
                return parsed

            except Exception as exc:
                logger.warning("Overpass API accommodation query failed for %s: %s", url, exc)

        # Fallback to local cache if available
        cached = get_cached_data(CACHE_KEY)
        if cached is not None and isinstance(cached, list):
            logger.info("Using cached accommodations after network API failure.")
            return cached

        raise AccommodationAcquisitionError(
            "Failed to fetch OSM accommodation POIs from Overpass API and no local cache was found."
        )

    def fetch_accommodations_around(
        self,
        latitude: float,
        longitude: float,
        radius_km: float = 50.0,
        force_refresh: bool = False,
    ) -> list[dict[str, Any]]:
        """
        Fetch real OSM accommodation/shelter POIs dynamically around any coordinate in India
        using OpenStreetMap Nominatim bounded search.
        """
        eff_radius = max(5.0, min(float(radius_km), 150.0))
        cache_key = f"osm_shelters_v2_{round(latitude, 1):.1f}_{round(longitude, 1):.1f}_{int(eff_radius)}"

        if not force_refresh:
            cached = get_cached_data(cache_key, max_age_seconds=7 * 24 * 3600.0)
            if cached is not None and isinstance(cached, list) and len(cached) > 0:
                logger.info("Loaded %d regional shelters from cache (%s).", len(cached), cache_key)
                return cached

        lat_delta = eff_radius / 111.0
        lon_delta = eff_radius / (111.0 * max(0.2, math.cos(math.radians(latitude))))
        s = round(latitude - lat_delta, 4)
        w = round(longitude - lon_delta, 4)
        n = round(latitude + lat_delta, 4)
        e = round(longitude + lon_delta, 4)
        viewbox = f"{w},{n},{e},{s}"

        headers = {"User-Agent": "HazardAI-India-DisasterIntelligence/3.0", "Accept": "application/json"}
        queries = [
            ("hospital", "hospital", True),
            ("shelter", "emergency_shelter", True),
            ("hotel", "hotel", False),
            ("guest house", "guest_house", False),
        ]

        results_by_id: dict[str, dict[str, Any]] = {}
        try:
            with httpx.Client(timeout=min(self.timeout, 12.0), headers=headers) as client:
                for q_str, default_type, is_shelter in queries:
                    try:
                        resp = client.get(
                            "https://nominatim.openstreetmap.org/search",
                            params={
                                "q": q_str,
                                "format": "jsonv2",
                                "viewbox": viewbox,
                                "bounded": 1,
                                "limit": 12,
                                "addressdetails": 1,
                            },
                        )
                        resp.raise_for_status()
                        items = resp.json()
                        if not isinstance(items, list):
                            continue
                        for item in items:
                            osm_type = item.get("osm_type", "node")
                            raw_id = item.get("osm_id")
                            if not raw_id:
                                continue
                            osm_id = f"{osm_type}/{raw_id}"
                            lat_val = item.get("lat")
                            lon_val = item.get("lon")
                            if lat_val is None or lon_val is None:
                                continue

                            name = item.get("name") or item.get("display_name", "").split(",")[0].strip()
                            if not name:
                                continue

                            results_by_id[osm_id] = {
                                "osm_id": osm_id,
                                "name": name,
                                "latitude": float(lat_val),
                                "longitude": float(lon_val),
                                "facility_type": item.get("type") or default_type,
                                "is_emergency_shelter": is_shelter,
                                "contact_phone": None,
                                "osm_tags": {
                                    "category": item.get("category", ""),
                                    "display_name": item.get("display_name", ""),
                                },
                                "price_per_night_inr": None,
                                "rating": None,
                                "capacity_beds": None,
                                "realtime_availability": None,
                            }
                    except Exception as exc:
                        logger.warning("Nominatim POI query '%s' failed around (%.4f, %.4f): %s", q_str, latitude, longitude, exc)
        except Exception as exc:
            logger.warning("Regional shelter client failed: %s", exc)

        parsed = list(results_by_id.values())
        if parsed:
            save_cached_data(cache_key, parsed)
            logger.info("Fetched %d OSM shelter/accommodation POIs around (%.4f, %.4f).", len(parsed), latitude, longitude)
            return parsed

        cached = get_cached_data(cache_key)
        if cached is not None and isinstance(cached, list):
            return cached
        return []
