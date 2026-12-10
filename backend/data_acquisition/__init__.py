"""
Data Acquisition Layer for AI-Powered Multi-Hazard Prediction System.

Provides real data loaders for:
- OpenStreetMap road networks
- OpenStreetMap accommodation & shelter POIs
- Open-Meteo real-time weather features
- Spatial terrain KD-Tree lookup (elevation, slope, aspect)
"""

from .accommodations import AccommodationAcquirer
from .cache import get_cached_data, save_cached_data
from .environmental import (
    EnvironmentalDataError,
    calculate_aspect_deg,
    calculate_slope_deg,
    fetch_environmental_data,
    fetch_meteorological_data,
    fetch_terrain_metrics,
    identify_location,
    is_within_india,
    is_within_uttarakhand,
)
from .road_network import RoadNetworkAcquirer
from .terrain import TerrainLookupEngine
from .weather import WeatherAcquirer

__all__ = [
    "RoadNetworkAcquirer",
    "AccommodationAcquirer",
    "WeatherAcquirer",
    "TerrainLookupEngine",
    "EnvironmentalDataError",
    "fetch_environmental_data",
    "fetch_terrain_metrics",
    "fetch_meteorological_data",
    "identify_location",
    "calculate_slope_deg",
    "calculate_aspect_deg",
    "is_within_india",
    "is_within_uttarakhand",
    "get_cached_data",
    "save_cached_data",
]
