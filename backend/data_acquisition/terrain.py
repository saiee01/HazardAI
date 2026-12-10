"""
Terrain & Environmental Feature Lookup Engine.

Uses scipy.spatial.cKDTree on verified repository dataset (wildfire_ml_ready.csv)
to provide nearest-neighbor spatial lookup for elevation, slope, and aspect.

Strictly preserves real dataset values. Does not fabricate missing terrain attributes.
"""

import math
import logging
from pathlib import Path
import pandas as pd
import numpy as np

try:
    from scipy.spatial import cKDTree
    HAS_SCIPY = True
except ImportError:
    HAS_SCIPY = False

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_DATASET_PATH = PROJECT_ROOT / "data" / "wildfire_ml_ready.csv"


def haversine_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate the great circle distance between two points in kilometers."""
    r = 6371.0  # Earth radius in km
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)

    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return r * c


class TerrainLookupEngine:
    """Spatial nearest-neighbor terrain lookup using scipy cKDTree on verified repo dataset."""

    def __init__(self, dataset_path: Path = DEFAULT_DATASET_PATH):
        self.dataset_path = Path(dataset_path)
        self.kdtree = None
        self.df = None
        self.is_initialized = False
        self._initialize()

    def _initialize(self) -> None:
        if not self.dataset_path.exists():
            logger.error("Terrain dataset not found: %s", self.dataset_path)
            return

        try:
            logger.info("Loading terrain dataset from: %s", self.dataset_path)
            # Read required columns only
            self.df = pd.read_csv(
                self.dataset_path,
                usecols=["latitude", "longitude", "elevation", "slope", "aspect"],
            )

            # Drop any NaNs
            self.df = self.df.dropna(subset=["latitude", "longitude", "elevation", "slope", "aspect"])
            self.df = self.df.reset_index(drop=True)

            coords = self.df[["latitude", "longitude"]].to_numpy()

            if HAS_SCIPY:
                self.kdtree = cKDTree(coords)
                logger.info("Built cKDTree index with %d spatial points.", len(self.df))
            else:
                logger.warning("scipy is not installed. KD-Tree indexing will be unavailable.")

            self.is_initialized = True
        except Exception as exc:
            logger.error("Failed to initialize TerrainLookupEngine: %s", exc, exc_info=True)
            self.is_initialized = False

    def get_terrain_features(
        self, latitude: float, longitude: float, max_distance_km: float = 25.0
    ) -> dict | None:
        """
        Query nearest terrain features (elevation, slope, aspect) for a coordinate.

        Returns dict with elevation, slope, aspect, distance_km or None if out of bounds / uninitialized.
        """
        if not self.is_initialized or self.df is None:
            logger.warning("TerrainLookupEngine is not initialized.")
            return None

        if self.kdtree is not None:
            # Query KD-tree for 1 nearest neighbor
            dist, idx = self.kdtree.query([latitude, longitude], k=1)
            row = self.df.iloc[idx]
            actual_lat = float(row["latitude"])
            actual_lon = float(row["longitude"])
            dist_km = haversine_distance_km(latitude, longitude, actual_lat, actual_lon)

            if dist_km > max_distance_km:
                logger.debug(
                    "Coordinate (%.4f, %.4f) nearest terrain sample is %.2f km away (max_distance_km=%.2f). Out of bounds.",
                    latitude, longitude, dist_km, max_distance_km
                )
                return None

            return {
                "elevation": float(row["elevation"]),
                "slope": float(row["slope"]),
                "aspect": float(row["aspect"]),
                "matched_latitude": actual_lat,
                "matched_longitude": actual_lon,
                "distance_km": round(dist_km, 3),
            }
        else:
            # Fallback linear search if scipy not available
            coords = self.df[["latitude", "longitude"]].to_numpy()
            dists_deg = np.hypot(coords[:, 0] - latitude, coords[:, 1] - longitude)
            idx = np.argmin(dists_deg)
            row = self.df.iloc[idx]
            actual_lat = float(row["latitude"])
            actual_lon = float(row["longitude"])
            dist_km = haversine_distance_km(latitude, longitude, actual_lat, actual_lon)

            if dist_km > max_distance_km:
                return None

            return {
                "elevation": float(row["elevation"]),
                "slope": float(row["slope"]),
                "aspect": float(row["aspect"]),
                "matched_latitude": actual_lat,
                "matched_longitude": actual_lon,
                "distance_km": round(dist_km, 3),
            }
