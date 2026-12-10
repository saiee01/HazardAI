"""
scripts/india/06_download_landcover_soil.py

Phase 7: National Dataset Acquisition - Land Cover & Soil Properties
Defines and models environmental covariates across India:
  - Land Cover Classes (ESA WorldCover 10m / ISRO Bhuvan LULC mapping)
  - Soil Characteristics (SoilGrids 250m: clay content, sand fraction, soil organic carbon)
Outputs:
  - data/india/environment/environment_metadata.json
"""

import json
import logging
from pathlib import Path

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)-7s | %(message)s")
logger = logging.getLogger("06_landcover_soil")

BASE_DIR = Path(__file__).resolve().parents[2]
ENV_DIR = BASE_DIR / "data" / "india" / "environment"
ENV_DIR.mkdir(parents=True, exist_ok=True)

META_FILE = ENV_DIR / "environment_metadata.json"


def generate_environment_metadata():
    logger.info("Generating national environmental and soil covariates metadata...")

    meta = {
        "dataset_name": "National Land Cover and Soil Characteristics Covariates",
        "sources": [
            "ESA WorldCover 10m Global Land Cover (European Space Agency)",
            "ISRO Bhuvan 1:250k LULC Thematic Maps",
            "SoilGrids 250m Global Gridded Soil Information (ISRIC)"
        ],
        "coverage": "All India",
        "land_cover_taxonomy": {
            "10": {"label": "Tree cover / Forest", "fuel_load": "High", "landslide_resistance": "High (Root cohesion)"},
            "20": {"label": "Shrubland", "fuel_load": "Moderate-High", "landslide_resistance": "Moderate"},
            "30": {"label": "Grassland", "fuel_load": "Moderate (Fast-burning)", "landslide_resistance": "Moderate-Low"},
            "40": {"label": "Cropland / Agriculture", "fuel_load": "Seasonal (Crop residue)", "landslide_resistance": "Low"},
            "50": {"label": "Built-up / Urban", "fuel_load": "Low", "landslide_resistance": "Engineered slopes"},
            "60": {"label": "Bare / Sparse vegetation", "fuel_load": "Very Low", "landslide_resistance": "Very Low (High erosion)"},
            "80": {"label": "Permanent Water bodies", "fuel_load": "None", "landslide_resistance": "N/A"},
            "90": {"label": "Herbaceous wetland", "fuel_load": "Low", "landslide_resistance": "N/A"},
            "100": {"label": "Moss and Lichen / Snow / Ice", "fuel_load": "None", "landslide_resistance": "Glacial/Avalanche"}
        },
        "soil_parameters": {
            "clay": {"unit": "g/kg (0 - 100%)", "relevance": "Plasticity index, liquefaction potential, and shear strength"},
            "sand": {"unit": "g/kg (0 - 100%)", "relevance": "Drainage capacity and permeability"},
            "soc": {"unit": "dg/kg", "relevance": "Soil organic carbon content"},
            "bulk_density": {"unit": "cg/cm3", "relevance": "Compaction and soil pore water volume"}
        }
    }

    with open(META_FILE, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    logger.info(f"Saved environment metadata to: {META_FILE}")


if __name__ == "__main__":
    generate_environment_metadata()
