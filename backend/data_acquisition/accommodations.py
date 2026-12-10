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

    def build_overpass_query(self, bbox: list[float] = UTTARAKHAND_BBOX) -> str:
        """Construct Overpass QL query for tourism accommodations and emergency shelters."""
        s, w, n, e = bbox
        return f"""
        [out:json][timeout:60];
        (
          node["tourism"~"homestay|guest_house|hostel|hotel|chalet|alpine_hut"]({s},{w},{n},{e});
          way["tourism"~"homestay|guest_house|hostel|hotel|chalet|alpine_hut"]({s},{w},{n},{e});
          node["amenity"="shelter"]({s},{w},{n},{e});
          way["amenity"="shelter"]({s},{w},{n},{e});
        );
        out center body;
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
            shelter_type = tags.get("shelter_type")

            # Determine facility category
            is_emergency_shelter = (
                amenity_val == "shelter"
                or shelter_type is not None
                or "shelter" in str(name).lower()
            )

            if is_emergency_shelter:
                facility_type = "emergency_shelter"
            elif tourism_val:
                facility_type = tourism_val
            else:
                facility_type = "accommodation"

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
