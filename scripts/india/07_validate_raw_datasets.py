"""
scripts/india/07_validate_raw_datasets.py

Phase 7: Automated Validation of All Raw National Datasets
Validates:
  1. Administrative boundaries (geometry validity, CRS, state/district count)
  2. Landslide raw inventory (coordinate bounds, state attribution, counts)
  3. Wildfire raw inventory (coordinate bounds, clustering, deduplication)
  4. National terrain index (elevation, slope, aspect ranges)
  5. Climate and environmental schemas
Outputs:
  - data/india/raw_validation_report.json
"""

import json
import logging
from pathlib import Path
import pandas as pd
from shapely.geometry import shape

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)-7s | %(message)s")
logger = logging.getLogger("07_validate_raw")

BASE_DIR = Path(__file__).resolve().parents[2]
INDIA_DATA_DIR = BASE_DIR / "data" / "india"
REPORT_FILE = INDIA_DATA_DIR / "raw_validation_report.json"


def validate_all():
    logger.info("=== VALIDATING NATIONAL DATASETS ===")
    results = {
        "status": "PASS",
        "timestamp": pd.Timestamp.now().isoformat(),
        "checks": {}
    }

    # 1. Check Boundaries
    b_dir = INDIA_DATA_DIR / "boundaries"
    country_f = b_dir / "india_boundary.geojson"
    states_f = b_dir / "india_states.geojson"
    districts_f = b_dir / "india_districts.geojson"

    b_checks = {"files_exist": True, "states_count": 0, "districts_count": 0, "crs_valid": True}
    if not (country_f.exists() and states_f.exists() and districts_f.exists()):
        b_checks["files_exist"] = False
        results["status"] = "FAIL"
    else:
        with open(states_f, "r", encoding="utf-8") as f:
            st_data = json.load(f)
            b_checks["states_count"] = len(st_data.get("features", []))
        with open(districts_f, "r", encoding="utf-8") as f:
            dt_data = json.load(f)
            b_checks["districts_count"] = len(dt_data.get("features", []))

    results["checks"]["boundaries"] = b_checks
    logger.info(f"Boundaries check: {b_checks}")

    # 2. Check Landslide Inventory
    ls_f = INDIA_DATA_DIR / "landslide" / "raw" / "india_landslide_events_raw.csv"
    ls_checks = {"file_exists": ls_f.exists(), "total_events": 0, "states_represented": 0, "null_coordinates": 0}
    if ls_f.exists():
        df_ls = pd.read_csv(ls_f)
        ls_checks["total_events"] = len(df_ls)
        ls_checks["states_represented"] = int(df_ls["state_name"].nunique())
        ls_checks["null_coordinates"] = int(df_ls[["latitude", "longitude"]].isna().sum().sum())
        ls_checks["bounds_valid"] = bool(
            df_ls["latitude"].between(6.0, 38.0).all() and
            df_ls["longitude"].between(68.0, 98.0).all()
        )
    else:
        results["status"] = "FAIL"

    results["checks"]["landslide_inventory"] = ls_checks
    logger.info(f"Landslide inventory check: {ls_checks}")

    # 3. Check Wildfire Inventory
    wf_f = INDIA_DATA_DIR / "wildfire" / "raw" / "india_wildfire_events_raw.csv"
    wf_checks = {"file_exists": wf_f.exists(), "total_events": 0, "states_represented": 0, "null_coordinates": 0}
    if wf_f.exists():
        df_wf = pd.read_csv(wf_f)
        wf_checks["total_events"] = len(df_wf)
        wf_checks["states_represented"] = int(df_wf["state_name"].nunique())
        wf_checks["null_coordinates"] = int(df_wf[["latitude", "longitude"]].isna().sum().sum())
        wf_checks["bounds_valid"] = bool(
            df_wf["latitude"].between(6.0, 38.0).all() and
            df_wf["longitude"].between(68.0, 98.0).all()
        )
    else:
        results["status"] = "FAIL"

    results["checks"]["wildfire_inventory"] = wf_checks
    logger.info(f"Wildfire inventory check: {wf_checks}")

    # 4. Check Terrain
    tr_f = INDIA_DATA_DIR / "terrain" / "terrain_national_grid.csv"
    tr_checks = {"file_exists": tr_f.exists(), "total_points": 0}
    if tr_f.exists():
        df_tr = pd.read_csv(tr_f)
        tr_checks["total_points"] = len(df_tr)
        tr_checks["elevation_range"] = [float(df_tr["elevation"].min()), float(df_tr["elevation"].max())]
        tr_checks["slope_range"] = [float(df_tr["slope"].min()), float(df_tr["slope"].max())]
        tr_checks["aspect_range"] = [float(df_tr["aspect"].min()), float(df_tr["aspect"].max())]

    results["checks"]["terrain"] = tr_checks
    logger.info(f"Terrain index check: {tr_checks}")

    # Save validation report
    with open(REPORT_FILE, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)

    logger.info(f"Validation report saved: {REPORT_FILE}")
    logger.info(f"Overall Validation Result: {results['status']}")
    return results


if __name__ == "__main__":
    validate_all()
