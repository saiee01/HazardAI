"""
OpenStreetMap Road Network Data Acquisition Component.

Queries real road network data for India via Overpass API:
https://overpass-api.de/api/interpreter

Preserves real node coordinates, road topology, geometry, edge lengths,
and highway classifications.

STRICT NON-FABRICATION RULE:
- Does NOT invent missing speed limits or road attributes (represented as None).
- Does NOT fabricate road geometry.
- Caches downloaded data locally in data/cache/osm_road_network_uttarakhand.json
  (kept as-is for backward compatibility; the OSRM engine handles India-wide routing).
"""

import math
import logging
from typing import Any
import httpx

from .cache import get_cached_data, save_cached_data

logger = logging.getLogger(__name__)

OVERPASS_API_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

# India bounding box [south, west, north, east]
# Used as the reference network for the local graph fallback.
# Real nationwide routing is performed by the OSRM public routing engine.
INDIA_BBOX = [6.75, 68.10, 35.70, 97.40]
# Kept for backward compat with existing cache files
UTTARAKHAND_BBOX = [28.70, 77.50, 31.50, 81.00]
CACHE_KEY = "osm_road_network_uttarakhand"


class RoadAcquisitionError(Exception):
    """Raised when road network acquisition fails."""
    pass


def haversine_distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate the great circle distance between two points in meters."""
    r = 6371000.0  # Earth radius in meters
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)

    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return r * c


def calculate_geometry_length_m(geometry: list[list[float]]) -> float:
    """Calculate cumulative length of a polyline geometry [[lat, lon], ...] in meters."""
    if len(geometry) < 2:
        return 0.0
    total_m = 0.0
    for i in range(len(geometry) - 1):
        p1, p2 = geometry[i], geometry[i + 1]
        total_m += haversine_distance_m(p1[0], p1[1], p2[0], p2[1])
    return total_m


def parse_maxspeed(speed_str: str | None) -> float | None:
    """Parse speed limit string to float km/h if present. Return None if missing/invalid."""
    if not speed_str:
        return None
    cleaned = "".join(c for c in speed_str if c.isdigit() or c == ".")
    if cleaned:
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


class RoadNetworkAcquirer:
    """Acquires and parses real OpenStreetMap road network data for Uttarakhand."""

    def __init__(self, timeout: float = 30.0):
        self.timeout = timeout

    def build_overpass_query(self, bbox: list[float] = UTTARAKHAND_BBOX) -> str:
        """Construct Overpass QL query for primary/secondary/trunk highways in bounding box."""
        s, w, n, e = bbox
        return f"""
        [out:json][timeout:60];
        (
          way["highway"~"trunk|primary|secondary|tertiary"]({s},{w},{n},{e});
        );
        out body;
        >;
        out skel qt;
        """

    def parse_overpass_response(self, data: dict[str, Any]) -> dict[str, Any]:
        """
        Parse Overpass API JSON response into nodes and edges.

        Preserves:
        - Node coordinates (lat, lon)
        - Edge topology (u, v)
        - Edge distance in meters
        - Highway classification
        - Road name (when present in tags)
        - Speed limit (when present in tags; None otherwise)
        - Oneway status
        """
        elements = data.get("elements", [])

        nodes: dict[str, dict[str, float]] = {}
        ways: list[dict[str, Any]] = []

        # Pass 1: Extract Nodes
        for elem in elements:
            if elem.get("type") == "node":
                node_id = str(elem["id"])
                nodes[node_id] = {
                    "lat": float(elem["lat"]),
                    "lon": float(elem["lon"]),
                }

        # Pass 2: Extract Ways & Edges
        edges: list[dict[str, Any]] = []

        for elem in elements:
            if elem.get("type") == "way":
                nodes_in_way = [str(nid) for nid in elem.get("nodes", [])]
                if len(nodes_in_way) < 2:
                    continue

                tags = elem.get("tags", {})
                highway_type = tags.get("highway", "unclassified")
                road_name = tags.get("name")
                maxspeed_val = parse_maxspeed(tags.get("maxspeed"))
                is_oneway = tags.get("oneway") == "yes"
                osm_way_id = str(elem["id"])

                # Build geometry points
                geometry = []
                for nid in nodes_in_way:
                    if nid in nodes:
                        geometry.append([nodes[nid]["lat"], nodes[nid]["lon"]])

                # Split way into segment edges between consecutive node pairs
                for i in range(len(nodes_in_way) - 1):
                    u_id = nodes_in_way[i]
                    v_id = nodes_in_way[i + 1]

                    if u_id in nodes and v_id in nodes:
                        seg_geom = [
                            [nodes[u_id]["lat"], nodes[u_id]["lon"]],
                            [nodes[v_id]["lat"], nodes[v_id]["lon"]],
                        ]
                        dist_m = calculate_geometry_length_m(seg_geom)

                        edge_data = {
                            "edge_id": f"{osm_way_id}_{i}",
                            "osm_way_id": osm_way_id,
                            "u": u_id,
                            "v": v_id,
                            "length_m": round(dist_m, 2),
                            "highway": highway_type,
                            "name": road_name,
                            "maxspeed_kmh": maxspeed_val,
                            "oneway": is_oneway,
                            "geometry": seg_geom,
                        }
                        edges.append(edge_data)

        logger.info("Parsed OSM response: %d nodes, %d road segment edges", len(nodes), len(edges))

        return {
            "source": "OpenStreetMap Overpass API",
            "bbox": UTTARAKHAND_BBOX,
            "node_count": len(nodes),
            "edge_count": len(edges),
            "nodes": nodes,
            "edges": edges,
        }

    def fetch_road_network(self, force_refresh: bool = False) -> dict[str, Any]:
        """
        Fetch real OSM road network for Uttarakhand.

        Checks local cache first unless force_refresh is True.
        """
        if not force_refresh:
            cached = get_cached_data(CACHE_KEY)
            if cached is not None and cached.get("node_count", 0) > 0:
                logger.info("Loaded OSM road network from local cache.")
                return cached

        query = self.build_overpass_query()

        headers = {"User-Agent": "MultiHazardEvacuationSystem/2.0 (Uttarakhand Hazard System)"}
        for url in OVERPASS_API_URLS:
            try:
                logger.info("Requesting OSM road network from Overpass API: %s", url)
                with httpx.Client(timeout=self.timeout, headers=headers) as client:
                    response = client.post(url, data={"data": query})
                    response.raise_for_status()
                    raw_data = response.json()


                parsed = self.parse_overpass_response(raw_data)
                save_cached_data(CACHE_KEY, parsed)
                return parsed

            except Exception as exc:
                logger.warning("Overpass API query failed for %s: %s", url, exc)

        # Fallback to local cache if network request failed
        cached = get_cached_data(CACHE_KEY)
        if cached is not None:
            logger.info("Using cached OSM road network after network API failure.")
            return cached

        raise RoadAcquisitionError("Failed to fetch OSM road network from Overpass API and no local cache was found.")
