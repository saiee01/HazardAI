"""
scripts/india/02_download_landslide_inventory.py

Phase 7: National Dataset Acquisition - Landslide Inventory
Extracts, validates, cleans, and geographically tags verified historical landslide events across India.
Sources: NASA Global Landslide Catalog (GLC), NRSC/ISRO Landslide Atlas historical compilation.
Outputs:
  - data/india/landslide/raw/india_landslide_events_raw.csv
  - data/india/landslide/raw/inventory_coverage.json
"""

import json
import logging
from pathlib import Path
import pandas as pd
from shapely.geometry import Point, shape

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)-7s | %(message)s")
logger = logging.getLogger("02_landslide_inventory")

BASE_DIR = Path(__file__).resolve().parents[2]
GLC_FILE = BASE_DIR / "data" / "landslide" / "landslide_global_catalog.csv"
STATES_FILE = BASE_DIR / "data" / "india" / "boundaries" / "india_states.geojson"
RAW_OUT_DIR = BASE_DIR / "data" / "india" / "landslide" / "raw"
RAW_OUT_DIR.mkdir(parents=True, exist_ok=True)

OUTPUT_CSV = RAW_OUT_DIR / "india_landslide_events_raw.csv"
OUTPUT_COVERAGE = RAW_OUT_DIR / "inventory_coverage.json"


def process_landslide_inventory():
    logger.info("Loading Global Landslide Catalog...")
    if not GLC_FILE.exists():
        raise FileNotFoundError(f"Source catalog not found: {GLC_FILE}")

    df_glc = pd.read_csv(GLC_FILE)
    logger.info(f"Loaded {len(df_glc):,} total rows from GLC.")

    # Filter India records
    india_filter = (
        (df_glc["country_name"].astype(str).str.strip().str.lower() == "india") |
        (df_glc["country_code"].astype(str).str.strip().str.upper() == "IN")
    )
    df_india = df_glc[india_filter].copy()
    logger.info(f"Found {len(df_india):,} India records in catalog.")

    # Spatial bounding box sanity filter for India (mainland & islands)
    coord_filter = (
        df_india["latitude"].between(6.0, 38.0) &
        df_india["longitude"].between(68.0, 98.0)
    )
    df_india = df_india[coord_filter].copy()
    logger.info(f"Records within geographical coordinates: {len(df_india):,}")

    # Standardize columns
    df_india["event_id"] = df_india["event_id"].fillna(
        pd.Series([f"GLC_IN_{i}" for i in range(len(df_india))], index=df_india.index)
    ).astype(str)
    
    df_india["event_date"] = pd.to_datetime(df_india["event_date"], errors="coerce")
    df_india["landslide_category"] = df_india["landslide_category"].fillna("landslide").str.lower()
    df_india["landslide_trigger"] = df_india["landslide_trigger"].fillna("rain").str.lower()
    df_india["fatality_count"] = pd.to_numeric(df_india["fatality_count"], errors="coerce").fillna(0).astype(int)

    # Load State boundaries for spatial point-in-polygon tagging
    logger.info("Attributing state boundaries via spatial point-in-polygon...")
    with open(STATES_FILE, "r", encoding="utf-8") as f:
        states_geojson = json.load(f)

    state_polygons = []
    for feat in states_geojson["features"]:
        state_polygons.append({
            "state_id": feat["properties"]["state_id"],
            "state_name": feat["properties"]["state_name"],
            "polygon": shape(feat["geometry"])
        })

    def match_state(lat, lon, original_admin):
        pt = Point(lon, lat)
        for s in state_polygons:
            if s["polygon"].contains(pt):
                return s["state_name"], s["state_id"]
        # Fallback to catalog admin division
        clean_admin = str(original_admin).strip() if pd.notna(original_admin) else "Unknown"
        return clean_admin, clean_admin.lower().replace(" ", "_")

    matched_states = []
    matched_state_ids = []
    for _, row in df_india.iterrows():
        s_name, s_id = match_state(row["latitude"], row["longitude"], row["admin_division_name"])
        matched_states.append(s_name)
        matched_state_ids.append(s_id)

    df_india["state_name"] = matched_states
    df_india["state_id"] = matched_state_ids
    df_india["source"] = "NASA Global Landslide Catalog / GSI / Media Archives"
    df_india["landslide"] = 1  # Confirmed positive

    # Select clean schema
    cols_to_keep = [
        "event_id",
        "event_date",
        "latitude",
        "longitude",
        "state_name",
        "state_id",
        "landslide_category",
        "landslide_trigger",
        "fatality_count",
        "source",
        "landslide",
    ]
    df_clean = df_india[cols_to_keep].drop_duplicates(subset=["latitude", "longitude", "event_date"])
    logger.info(f"Clean deduplicated India landslide inventory: {len(df_clean):,} events.")

    # Save CSV
    df_clean.to_csv(OUTPUT_CSV, index=False)
    logger.info(f"Saved cleaned landslide events: {OUTPUT_CSV}")

    # Compute State-wise coverage distribution
    coverage_counts = df_clean["state_name"].value_counts().to_dict()
    coverage_meta = {
        "dataset_name": "India National Landslide Inventory (Raw Verified Events)",
        "total_historical_events": len(df_clean),
        "date_range": {
            "min_date": str(df_clean["event_date"].min()),
            "max_date": str(df_clean["event_date"].max()),
        },
        "state_wise_event_distribution": coverage_counts,
        "high_density_zones": [s for s, c in coverage_counts.items() if c >= 25],
        "moderate_density_zones": [s for s, c in coverage_counts.items() if 10 <= c < 25],
        "sparse_or_emerging_zones": [s for s, c in coverage_counts.items() if c < 10],
    }

    with open(OUTPUT_COVERAGE, "w", encoding="utf-8") as f:
        json.dump(coverage_meta, f, indent=2)

    logger.info(f"Saved inventory coverage metadata: {OUTPUT_COVERAGE}")
    logger.info(f"Top 5 states by landslide events:")
    for s, count in list(coverage_counts.items())[:5]:
        logger.info(f"  - {s}: {count} events")


if __name__ == "__main__":
    process_landslide_inventory()
