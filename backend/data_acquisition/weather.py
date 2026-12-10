"""
Weather Data Acquisition Component.

Queries real-time meteorological features from the public Open-Meteo API.
http://api.open-meteo.com/v1/forecast

Strictly returns only values provided by the public API.
Does NOT fabricate default or fake weather numbers.
"""

import logging
import time
from typing import Any
import httpx

from .cache import get_cached_data, save_cached_data

logger = logging.getLogger(__name__)

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
WEATHER_CACHE_TTL_SECONDS = 3600.0  # 1 hour cache TTL for weather coordinates


class WeatherAPIError(Exception):
    """Raised when weather API request fails or returns invalid data."""
    pass


class WeatherAcquirer:
    """Acquires real-time weather features from Open-Meteo API with local caching."""

    def __init__(self, timeout: float = 10.0):
        self.timeout = timeout

    def fetch_weather(self, latitude: float, longitude: float) -> dict[str, Any]:
        """
        Fetch real-time weather for (latitude, longitude).

        Returns dict:
            latitude: float
            longitude: float
            rainfall: float (mm)
            temperature: float (Celsius)
            humidity: float (percent)
            wind_speed: float (m/s)
            wind_direction: float (degrees)
            timestamp: str
            source: str
        """

        # Round lat/lon to 2 decimal places (~1.1 km) for cache key
        cache_key = f"weather_{round(latitude, 2)}_{round(longitude, 2)}"
        cached = get_cached_data(cache_key, max_age_seconds=WEATHER_CACHE_TTL_SECONDS)
        if cached is not None:
            logger.info("Using cached weather data for (%.2f, %.2f)", latitude, longitude)
            return cached

        params = {
            "latitude": latitude,
            "longitude": longitude,
            "current": "temperature_2m,relative_humidity_2m,rain,wind_speed_10m,wind_direction_10m",
            "timezone": "auto",
        }

        headers = {"User-Agent": "MultiHazardEvacuationSystem/2.0 (Uttarakhand Hazard System)"}
        try:
            logger.info("Querying Open-Meteo API for (%.4f, %.4f)", latitude, longitude)
            with httpx.Client(timeout=self.timeout, headers=headers) as client:
                response = client.get(OPEN_METEO_URL, params=params)
                response.raise_for_status()
                data = response.json()


            current = data.get("current")
            if not current:
                raise WeatherAPIError(f"Open-Meteo response missing 'current' field for ({latitude}, {longitude})")

            # Extract exact fields from API response
            temp_c = current.get("temperature_2m")
            humidity_pct = current.get("relative_humidity_2m")
            rain_mm = current.get("rain")
            wind_speed_kmh = current.get("wind_speed_10m")
            wind_dir_deg = current.get("wind_direction_10m")
            timestamp = current.get("time")

            # Verify all required fields are supplied by API
            missing_fields = []
            if temp_c is None: missing_fields.append("temperature_2m")
            if humidity_pct is None: missing_fields.append("relative_humidity_2m")
            if rain_mm is None: missing_fields.append("rain")
            if wind_speed_kmh is None: missing_fields.append("wind_speed_10m")
            if wind_dir_deg is None: missing_fields.append("wind_direction_10m")

            if missing_fields:
                raise WeatherAPIError(f"Open-Meteo API response missing fields: {missing_fields}")

            # Convert wind speed from km/h to m/s for Wildfire model (1 km/h = 1 / 3.6 m/s)
            wind_speed_ms = round(float(wind_speed_kmh) / 3.6, 3)

            result = {
                "latitude": float(latitude),
                "longitude": float(longitude),
                "rainfall": float(rain_mm),
                "temperature": float(temp_c),
                "humidity": float(humidity_pct),
                "wind_speed": wind_speed_ms,
                "wind_direction": float(wind_dir_deg),
                "timestamp": str(timestamp),
                "source": "Open-Meteo API",
                "fetched_at": time.time(),
            }

            save_cached_data(cache_key, result)
            return result

        except httpx.HTTPError as exc:
            logger.error("HTTP error querying Open-Meteo API: %s", exc)
            raise WeatherAPIError(f"Open-Meteo API HTTP failure: {exc}") from exc
        except Exception as exc:
            logger.error("Failed to parse weather API response: %s", exc)
            raise WeatherAPIError(f"Weather acquisition error: {exc}") from exc
