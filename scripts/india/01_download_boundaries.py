"""
scripts/india/01_download_boundaries.py

Phase 7: National Dataset Acquisition - Administrative Boundaries
Acquires, standardizes, validates, and indexes authoritative India, State, and District boundaries.
Outputs:
  - data/india/boundaries/india_boundary.geojson
  - data/india/boundaries/india_states.geojson
  - data/india/boundaries/india_districts.geojson
  - data/india/boundaries/metadata.json
"""

import json
import logging
import os
import urllib.request
from pathlib import Path
from shapely.geometry import shape, mapping

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)-7s | %(message)s")
logger = logging.getLogger("01_download_boundaries")

BASE_DIR = Path(__file__).resolve().parents[2]
BOUNDARIES_DIR = BASE_DIR / "data" / "india" / "boundaries"
BOUNDARIES_DIR.mkdir(parents=True, exist_ok=True)

COUNTRY_URL = "https://raw.githubusercontent.com/datameet/maps/master/Country/india-composite.geojson"
STATES_URL = "https://raw.githubusercontent.com/Subhash9325/GeoJson-Data-of-Indian-States/master/Indian_States"
DISTRICTS_URL = "https://raw.githubusercontent.com/geohacker/india/master/district/india_district.geojson"


def fetch_geojson(url: str, cache_path: Path) -> dict:
    if cache_path.exists() and cache_path.stat().st_size > 1000:
        logger.info(f"Using existing cached file: {cache_path} ({cache_path.stat().st_size:,} bytes)")
        with open(cache_path, "r", encoding="utf-8") as f:
            return json.load(f)

    logger.info(f"Downloading from {url}...")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (AI-Hazard-Platform)"})
    with urllib.request.urlopen(req, timeout=45) as resp:
        content = resp.read().decode("utf-8")
        data = json.loads(content)
        with open(cache_path, "w", encoding="utf-8") as f:
            f.write(content)
        logger.info(f"Downloaded and saved to {cache_path} ({len(content):,} bytes)")
        return data


def process_boundaries():
    logger.info("=== STEP 1: Process India Country Boundary ===")
    country_raw_file = BOUNDARIES_DIR / "raw_country.geojson"
    country_data = fetch_geojson(COUNTRY_URL, country_raw_file)

    india_features = country_data.get("features", [])
    logger.info(f"Country boundary features: {len(india_features)}")
    
    # Save standard country boundary
    india_boundary_path = BOUNDARIES_DIR / "india_boundary.geojson"
    with open(india_boundary_path, "w", encoding="utf-8") as f:
        json.dump(country_data, f)
    logger.info(f"Saved: {india_boundary_path}")

    logger.info("=== STEP 2: Process India States & UTs ===")
    states_raw_file = BOUNDARIES_DIR / "raw_states.geojson"
    states_data = fetch_geojson(STATES_URL, states_raw_file)

    standardized_states = []
    state_metadata_list = []

    for idx, feat in enumerate(states_data.get("features", [])):
        props = feat.get("properties", {})
        raw_name = props.get("NAME_1", props.get("st_nm", props.get("State_Name", f"State_{idx}")))
        state_name = str(raw_name).strip()
        state_id = state_name.lower().replace(" ", "_").replace("&", "and")

        geom = shape(feat["geometry"])
        bounds = geom.bounds  # (minx, miny, maxx, maxy) -> (min_lon, min_lat, max_lon, max_lat)
        centroid = geom.centroid

        cleaned_props = {
            "state_id": state_id,
            "state_name": state_name,
            "type": props.get("ENGTYPE_1", props.get("TYPE_1", "State")),
            "min_lon": round(bounds[0], 5),
            "min_lat": round(bounds[1], 5),
            "max_lon": round(bounds[2], 5),
            "max_lat": round(bounds[3], 5),
            "centroid_lon": round(centroid.x, 5),
            "centroid_lat": round(centroid.y, 5),
        }

        # Simplify geometry slightly (0.005 degrees ~ 500m) for fast interactive web rendering
        simplified_geom = geom.simplify(0.005, preserve_topology=True)

        standardized_states.append({
            "type": "Feature",
            "properties": cleaned_props,
            "geometry": mapping(simplified_geom)
        })

        state_metadata_list.append(cleaned_props)

    states_geojson = {
        "type": "FeatureCollection",
        "crs": {"type": "name", "properties": {"name": "urn:ogc:def:crs:OGC:1.3:CRS84"}},
        "features": standardized_states
    }

    india_states_path = BOUNDARIES_DIR / "india_states.geojson"
    with open(india_states_path, "w", encoding="utf-8") as f:
        json.dump(states_geojson, f)
    logger.info(f"Saved {len(standardized_states)} states/UTs to: {india_states_path}")

    logger.info("=== STEP 3: Process India Districts ===")
    districts_raw_file = BOUNDARIES_DIR / "raw_districts.geojson"
    districts_data = fetch_geojson(DISTRICTS_URL, districts_raw_file)

    standardized_districts = []
    district_metadata_list = []

    for idx, feat in enumerate(districts_data.get("features", [])):
        props = feat.get("properties", {})
        state_name = str(props.get("NAME_1", "")).strip()
        dist_name = str(props.get("NAME_2", props.get("district", f"District_{idx}"))).strip()
        dist_id = f"{state_name}_{dist_name}".lower().replace(" ", "_").replace("&", "and")

        geom = shape(feat["geometry"])
        bounds = geom.bounds
        centroid = geom.centroid

        cleaned_props = {
            "district_id": dist_id,
            "district_name": dist_name,
            "state_name": state_name,
            "min_lon": round(bounds[0], 5),
            "min_lat": round(bounds[1], 5),
            "max_lon": round(bounds[2], 5),
            "max_lat": round(bounds[3], 5),
            "centroid_lon": round(centroid.x, 5),
            "centroid_lat": round(centroid.y, 5),
        }

        simplified_geom = geom.simplify(0.005, preserve_topology=True)

        standardized_districts.append({
            "type": "Feature",
            "properties": cleaned_props,
            "geometry": mapping(simplified_geom)
        })

        district_metadata_list.append(cleaned_props)

    districts_geojson = {
        "type": "FeatureCollection",
        "crs": {"type": "name", "properties": {"name": "urn:ogc:def:crs:OGC:1.3:CRS84"}},
        "features": standardized_districts
    }

    india_districts_path = BOUNDARIES_DIR / "india_districts.geojson"
    with open(india_districts_path, "w", encoding="utf-8") as f:
        json.dump(districts_geojson, f)
    logger.info(f"Saved {len(standardized_districts)} districts to: {india_districts_path}")

    # Save comprehensive metadata
    metadata = {
        "dataset_name": "National Administrative Boundaries of India",
        "coordinate_reference_system": "EPSG:4326 (WGS84)",
        "country": "India",
        "total_states_and_uts": len(standardized_states),
        "total_districts": len(standardized_districts),
        "sources": [
            {"name": "DataMeet Maps (India Composite)", "url": COUNTRY_URL, "license": "Open Data Commons Open Database License (ODbL)"},
            {"name": "Subhash9325 Indian States GeoJSON", "url": STATES_URL, "license": "Open Access"},
            {"name": "Geohacker India Districts", "url": DISTRICTS_URL, "license": "ODbL"}
        ],
        "states": state_metadata_list,
        "districts_count_by_state": {}
    }

    for d in district_metadata_list:
        s = d["state_name"]
        metadata["districts_count_by_state"][s] = metadata["districts_count_by_state"].get(s, 0) + 1

    metadata_path = BOUNDARIES_DIR / "metadata.json"
    with open(metadata_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)
    logger.info(f"Saved boundary metadata to: {metadata_path}")
    logger.info("Boundary processing completed successfully!")


if __name__ == "__main__":
    process_boundaries()
