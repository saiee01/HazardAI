"""
Centralized Environmental Data Service for HazardAI.

Provides reusable, India-wide acquisition and terrain-derivation functions:
- Elevation retrieval (Open-Meteo Elevation API / Copernicus DEM)
- DEM slope & aspect calculation (Horn's 3x3 finite-difference method)
- Trailing 24h rainfall retrieval (Open-Meteo Hourly/Daily Precipitation, mm/24h)
- Real-time weather retrieval (Open-Meteo Forecast API: °C, %, m/s, °)
- Reverse geocoding / location identification (OpenStreetMap Nominatim)

STRICT NON-FABRICATION RULE:
- Never invents hardcoded, random, or stale fallback values when an API fails.
- Preserves exact coordinates (6+ decimal places) for API queries.
- Caches responses with appropriate TTLs and retry/backoff logic.
"""

from __future__ import annotations

import logging
import math
import time
from datetime import datetime, timezone
from typing import Any

import httpx

from .cache import get_cached_data, save_cached_data

logger = logging.getLogger(__name__)

OPEN_METEO_ELEVATION_URL = "https://api.open-meteo.com/v1/elevation"
OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse"

TERRAIN_CACHE_TTL_SECONDS = 30 * 24 * 3600.0  # 30 days (topography is static)
WEATHER_CACHE_TTL_SECONDS = 900.0  # 15 minutes
LOCATION_CACHE_TTL_SECONDS = 7 * 24 * 3600.0  # 7 days

INDIA_BOUNDS = {
    "lat_min": 6.0,
    "lat_max": 38.0,
    "lon_min": 68.0,
    "lon_max": 98.0,
}

UTTARAKHAND_BOUNDS = {
    "lat_min": 28.70,
    "lat_max": 31.50,
    "lon_min": 77.50,
    "lon_max": 81.00,
}

USER_AGENT = "HazardAI-India-DisasterIntelligence/3.0"


class EnvironmentalDataError(Exception):
    """Raised when an environmental data provider fails or returns invalid data."""


def is_within_india(latitude: float, longitude: float) -> bool:
    """Return True if coordinates fall within the Indian geographical bounding box."""
    return (
        INDIA_BOUNDS["lat_min"] <= latitude <= INDIA_BOUNDS["lat_max"]
        and INDIA_BOUNDS["lon_min"] <= longitude <= INDIA_BOUNDS["lon_max"]
    )


def is_within_uttarakhand(latitude: float, longitude: float) -> bool:
    """Return True if coordinates fall within the validated Uttarakhand model domain."""
    return (
        UTTARAKHAND_BOUNDS["lat_min"] <= latitude <= UTTARAKHAND_BOUNDS["lat_max"]
        and UTTARAKHAND_BOUNDS["lon_min"] <= longitude <= UTTARAKHAND_BOUNDS["lon_max"]
    )


def _get_json_with_retries(
    url: str,
    params: dict[str, Any],
    timeout: float = 10.0,
    retries: int = 2,
    headers: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Perform an HTTP GET request returning parsed JSON, retrying on transient errors."""
    req_headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if headers:
        req_headers.update(headers)

    last_exc: Exception | None = None
    for attempt in range(retries + 1):
        try:
            with httpx.Client(timeout=timeout, headers=req_headers) as client:
                resp = client.get(url, params=params)
                resp.raise_for_status()
                return resp.json()
        except Exception as exc:
            last_exc = exc
            if attempt < retries:
                backoff = 0.4 * (attempt + 1)
                logger.warning(
                    "Request to %s failed (attempt %d/%d): %s. Retrying in %.1fs...",
                    url,
                    attempt + 1,
                    retries + 1,
                    exc,
                    backoff,
                )
                time.sleep(backoff)

    raise EnvironmentalDataError(f"Request to {url} failed after {retries + 1} attempts: {last_exc}")


# ============================================================
# TERRAIN: ELEVATION, SLOPE & ASPECT (COPERNICUS DEM VIA OPEN-METEO)
# ============================================================

def calculate_slope_deg(z_grid: list[float], cell_x_m: float, cell_y_m: float) -> float:
    """
    Calculate terrain slope angle in degrees (0-90) using Horn's 3x3 finite-difference method.

    z_grid ordering:
        0: NW, 1: N, 2: NE,
        3: W,  4: C, 5: E,
        6: SW, 7: S, 8: SE
    """
    if len(z_grid) != 9 or cell_x_m <= 0 or cell_y_m <= 0:
        raise ValueError("Invalid 3x3 elevation grid or cell spacing for slope calculation.")

    dz_dx = ((z_grid[2] + 2.0 * z_grid[5] + z_grid[8]) - (z_grid[0] + 2.0 * z_grid[3] + z_grid[6])) / (8.0 * cell_x_m)
    dz_dy = ((z_grid[0] + 2.0 * z_grid[1] + z_grid[2]) - (z_grid[6] + 2.0 * z_grid[7] + z_grid[8])) / (8.0 * cell_y_m)

    slope_rad = math.atan(math.hypot(dz_dx, dz_dy))
    slope_deg = math.degrees(slope_rad)
    return round(min(90.0, max(0.0, slope_deg)), 2)


def calculate_aspect_deg(z_grid: list[float], cell_x_m: float, cell_y_m: float) -> float:
    """
    Calculate terrain aspect in compass degrees [0, 360) using Horn's 3x3 method.

    Convention: Steepest downslope direction clockwise from North
    (0° = North, 90° = East, 180° = South, 270° = West). Returns 0.0 for flat terrain.
    """
    if len(z_grid) != 9 or cell_x_m <= 0 or cell_y_m <= 0:
        raise ValueError("Invalid 3x3 elevation grid or cell spacing for aspect calculation.")

    dz_dx = ((z_grid[2] + 2.0 * z_grid[5] + z_grid[8]) - (z_grid[0] + 2.0 * z_grid[3] + z_grid[6])) / (8.0 * cell_x_m)
    dz_dy = ((z_grid[0] + 2.0 * z_grid[1] + z_grid[2]) - (z_grid[6] + 2.0 * z_grid[7] + z_grid[8])) / (8.0 * cell_y_m)

    if abs(dz_dx) < 1e-12 and abs(dz_dy) < 1e-12:
        return 0.0

    # Downslope vector in (East, North) coordinates is (-dz_dx, -dz_dy)
    aspect_deg = (math.degrees(math.atan2(-dz_dx, -dz_dy)) + 360.0) % 360.0
    return round(aspect_deg, 2)


def fetch_terrain_metrics(latitude: float, longitude: float) -> dict[str, Any]:
    """
    Retrieve elevation and compute DEM-derived slope & aspect for (latitude, longitude).

    Uses a 3x3 Copernicus DEM GLO-90 grid (~90-100m spacing) via Open-Meteo Elevation API.
    """
    cache_key = f"env_terrain_{round(latitude, 5)}_{round(longitude, 5)}"
    cached = get_cached_data(cache_key, max_age_seconds=TERRAIN_CACHE_TTL_SECONDS)
    if cached is not None:
        return cached

    # ~100m pixel spacing matching Copernicus DEM 90m resolution
    dlat = 0.0009
    cos_lat = max(math.cos(math.radians(latitude)), 0.2)
    dlon = dlat / cos_lat

    lats = [
        latitude + dlat, latitude + dlat, latitude + dlat,
        latitude,        latitude,        latitude,
        latitude - dlat, latitude - dlat, latitude - dlat,
    ]
    lons = [
        longitude - dlon, longitude, longitude + dlon,
        longitude - dlon, longitude, longitude + dlon,
        longitude - dlon, longitude, longitude + dlon,
    ]

    data = _get_json_with_retries(
        OPEN_METEO_ELEVATION_URL,
        params={
            "latitude": ",".join(f"{val:.6f}" for val in lats),
            "longitude": ",".join(f"{val:.6f}" for val in lons),
        },
        timeout=10.0,
    )

    elevations = data.get("elevation")
    if not isinstance(elevations, list) or len(elevations) != 9 or any(v is None for v in elevations):
        raise EnvironmentalDataError(f"Open-Meteo Elevation API returned incomplete 3x3 DEM grid: {elevations}")

    z_grid = [float(v) for v in elevations]
    cell_y_m = dlat * 111320.0
    cell_x_m = dlon * 111320.0 * cos_lat

    center_elev = round(z_grid[4], 2)
    slope_deg = calculate_slope_deg(z_grid, cell_x_m, cell_y_m)
    aspect_deg = calculate_aspect_deg(z_grid, cell_x_m, cell_y_m)

    result = {
        "elevation": center_elev,
        "slope": slope_deg,
        "aspect": aspect_deg,
        "source": "Open-Meteo Elevation API (Copernicus DEM 90m 3x3 stencil)",
    }
    save_cached_data(cache_key, result)
    return result


# ============================================================
# METEOROLOGY: RAINFALL & WEATHER (OPEN-METEO FORECAST API)
# ============================================================

def extract_24h_rainfall_mm(forecast_data: dict[str, Any]) -> tuple[float | None, str]:
    """
    Extract trailing 24-hour observed precipitation total (mm/24h) matching the
    daily mm/day convention used during model training (NASA POWER PRECTOTCORR).
    """
    hourly = forecast_data.get("hourly") or {}
    times = hourly.get("time") or []
    precips = hourly.get("precipitation") or []
    current = forecast_data.get("current") or {}
    cur_time = current.get("time")

    if times and precips and len(times) == len(precips):
        idx = len(times) - 1
        if isinstance(cur_time, str) and len(cur_time) >= 13:
            target_hour = cur_time[:13] + ":00"
            if target_hour in times:
                idx = times.index(target_hour)
            else:
                # Find the latest hourly slot <= target_hour
                earlier = [i for i, t in enumerate(times) if t <= target_hour]
                if earlier:
                    idx = earlier[-1]

        window = [float(p) for p in precips[max(0, idx - 23): idx + 1] if p is not None]
        if window:
            return round(sum(window), 2), "Open-Meteo Hourly Precipitation (trailing 24h sum, mm)"

    daily = forecast_data.get("daily") or {}
    daily_precips = daily.get("precipitation_sum") or []
    if daily_precips and daily_precips[0] is not None:
        return round(float(daily_precips[0]), 2), "Open-Meteo Daily Precipitation Sum (mm/day)"

    if current.get("precipitation") is not None:
        return round(float(current["precipitation"]), 2), "Open-Meteo Current Precipitation (mm)"

    return None, "Unavailable"


def fetch_meteorological_data(latitude: float, longitude: float) -> dict[str, Any]:
    """
    Retrieve trailing 24h rainfall and current weather conditions from Open-Meteo.

    Units match the trained models exactly:
    - rainfall: mm (24h accumulation)
    - temperature: °C
    - humidity: % (0-100)
    - wind_speed: m/s (explicitly requested via wind_speed_unit=ms)
    - wind_direction: degrees (0-360, meteorological direction wind blows FROM)
    """
    cache_key = f"env_weather_{round(latitude, 3)}_{round(longitude, 3)}"
    cached = get_cached_data(cache_key, max_age_seconds=WEATHER_CACHE_TTL_SECONDS)
    if cached is not None:
        return cached

    data = _get_json_with_retries(
        OPEN_METEO_FORECAST_URL,
        params={
            "latitude": latitude,
            "longitude": longitude,
            "current": "temperature_2m,relative_humidity_2m,rain,precipitation,wind_speed_10m,wind_direction_10m",
            "hourly": "precipitation,rain",
            "daily": "precipitation_sum,rain_sum",
            "past_days": 1,
            "forecast_days": 1,
            "wind_speed_unit": "ms",
            "timezone": "auto",
        },
        timeout=10.0,
    )

    current = data.get("current")
    if not isinstance(current, dict):
        raise EnvironmentalDataError("Open-Meteo Forecast API response missing 'current' object.")

    rainfall_mm, rainfall_source = extract_24h_rainfall_mm(data)

    temp_c = current.get("temperature_2m")
    humidity_pct = current.get("relative_humidity_2m")
    wind_speed_ms = current.get("wind_speed_10m")
    wind_dir_deg = current.get("wind_direction_10m")
    obs_time = current.get("time")

    result = {
        "rainfall": rainfall_mm,
        "rainfall_source": rainfall_source,
        "temperature": round(float(temp_c), 2) if temp_c is not None else None,
        "humidity": round(float(humidity_pct), 2) if humidity_pct is not None else None,
        "wind_speed": round(float(wind_speed_ms), 2) if wind_speed_ms is not None else None,
        "wind_direction": round(float(wind_dir_deg), 1) if wind_dir_deg is not None else None,
        "observation_time": str(obs_time) if obs_time is not None else None,
        "source": "Open-Meteo Weather API",
    }
    save_cached_data(cache_key, result)
    return result


# ============================================================
# LOCATION IDENTIFICATION (NOMINATIM REVERSE GEOCODING)
# ============================================================

def identify_location(latitude: float, longitude: float) -> dict[str, Any]:
    """Identify place name / administrative region using OpenStreetMap Nominatim."""
    cache_key = f"env_loc_{round(latitude, 4)}_{round(longitude, 4)}"
    cached = get_cached_data(cache_key, max_age_seconds=LOCATION_CACHE_TTL_SECONDS)
    if cached is not None:
        return cached

    data = _get_json_with_retries(
        NOMINATIM_REVERSE_URL,
        params={
            "lat": f"{latitude:.6f}",
            "lon": f"{longitude:.6f}",
            "format": "json",
            "addressdetails": 1,
            "zoom": 14,
        },
        timeout=6.0,
        retries=1,
        headers={"Accept-Language": "en"},
    )

    if "error" in data:
        return {
            "location_name": None,
            "state_name": None,
            "source": "OpenStreetMap Nominatim (no named feature at coordinate)",
        }

    addr = data.get("address") or {}
    locality = (
        addr.get("city")
        or addr.get("town")
        or addr.get("village")
        or addr.get("suburb")
        or addr.get("county")
        or addr.get("state_district")
    )
    state = addr.get("state")

    if locality and state:
        short_name = f"{locality}, {state}"
    elif state:
        short_name = state
    else:
        display = data.get("display_name", "")
        parts = [p.strip() for p in display.split(",") if p.strip()]
        short_name = ", ".join(parts[:3]) if parts else None

    result = {
        "location_name": short_name,
        "state_name": state,
        "display_name": data.get("display_name"),
        "source": "OpenStreetMap Nominatim Reverse Geocoding",
    }
    save_cached_data(cache_key, result)
    return result


# ============================================================
# UNIFIED ORCHESTRATOR
# ============================================================

def fetch_environmental_data(
    latitude: float,
    longitude: float,
    hazard_type: str = "all",
) -> dict[str, Any]:
    """
    Fetch real-time environmental, terrain, meteorological, and location data
    for a coordinate anywhere in India.

    Preserves exact coordinates and never fabricates missing fields.
    """
    lat = float(latitude)
    lon = float(longitude)
    within_india = is_within_india(lat, lon)

    data_sources: dict[str, str] = {}
    field_sources: dict[str, str] = {}
    warnings: list[str] = []
    missing_fields: list[str] = []

    if not within_india:
        warnings.append(
            f"Coordinates ({lat:.5f}, {lon:.5f}) are outside the Indian geographical boundary "
            "(6.0°N–38.0°N, 68.0°E–98.0°E)."
        )

    # 1. Location identification (best-effort)
    location_name: str | None = None
    state_name: str | None = None
    try:
        loc_info = identify_location(lat, lon)
        location_name = loc_info.get("location_name")
        state_name = loc_info.get("state_name")
        data_sources["geocoding"] = loc_info.get("source", "OpenStreetMap Nominatim")
    except Exception as exc:
        logger.warning("Location identification failed at (%.5f, %.5f): %s", lat, lon, exc)
        data_sources["geocoding"] = f"Unavailable ({exc})"

    # 2. Terrain (Elevation, Slope, Aspect)
    elevation: float | None = None
    slope: float | None = None
    aspect: float | None = None
    try:
        terrain = fetch_terrain_metrics(lat, lon)
        elevation = terrain["elevation"]
        slope = terrain["slope"]
        aspect = terrain["aspect"]
        data_sources["terrain"] = terrain["source"]
        field_sources["elevation"] = "auto"
        field_sources["slope"] = "auto"
        field_sources["aspect"] = "auto"
    except Exception as exc:
        logger.error("Terrain fetch failed at (%.5f, %.5f): %s", lat, lon, exc)
        data_sources["terrain"] = f"Unavailable ({exc})"
        missing_fields.extend(["elevation", "slope", "aspect"])
        warnings.append(f"Terrain DEM retrieval failed: {exc}")

    # 3. Meteorology (Rainfall + Weather)
    rainfall: float | None = None
    temperature: float | None = None
    humidity: float | None = None
    wind_speed: float | None = None
    wind_direction: float | None = None
    try:
        meteo = fetch_meteorological_data(lat, lon)
        rainfall = meteo["rainfall"]
        data_sources["rainfall"] = meteo["rainfall_source"]
        if rainfall is not None:
            field_sources["rainfall"] = "auto"
        else:
            missing_fields.append("rainfall")

        if hazard_type in ("wildfire", "all"):
            temperature = meteo["temperature"]
            humidity = meteo["humidity"]
            wind_speed = meteo["wind_speed"]
            wind_direction = meteo["wind_direction"]
            obs_time = meteo.get("observation_time")
            data_sources["weather"] = (
                f"{meteo['source']} (observed {obs_time})" if obs_time else meteo["source"]
            )
            for wf_key, wf_val in (
                ("temperature", temperature),
                ("humidity", humidity),
                ("wind_speed", wind_speed),
                ("wind_direction", wind_direction),
            ):
                if wf_val is not None:
                    field_sources[wf_key] = "auto"
                else:
                    missing_fields.append(wf_key)
    except Exception as exc:
        logger.error("Meteorological fetch failed at (%.5f, %.5f): %s", lat, lon, exc)
        data_sources["rainfall"] = f"Unavailable ({exc})"
        missing_fields.append("rainfall")
        if hazard_type in ("wildfire", "all"):
            data_sources["weather"] = f"Unavailable ({exc})"
            missing_fields.extend(["temperature", "humidity", "wind_speed", "wind_direction"])
        warnings.append(f"Weather & rainfall retrieval failed: {exc}")

    # Determine status
    required = ["rainfall", "elevation", "slope", "aspect"]
    if hazard_type in ("wildfire", "all"):
        required.extend(["temperature", "humidity", "wind_speed", "wind_direction"])

    missing_required = [f for f in required if f in missing_fields]
    if not missing_required:
        data_status = "success"
        message = "Live environmental data retrieved successfully."
    elif len(missing_required) < len(required):
        data_status = "partial"
        message = f"Partial environmental data retrieved. Missing fields: {', '.join(missing_required)}."
    else:
        data_status = "error"
        message = "Failed to retrieve environmental data from external providers."

    return {
        "latitude": lat,
        "longitude": lon,
        "within_india": within_india,
        "within_validated_model_domain": within_india,
        "location_name": location_name,
        "state_name": state_name,
        "rainfall": rainfall,
        "elevation": elevation,
        "slope": slope,
        "aspect": aspect,
        "temperature": temperature,
        "humidity": humidity,
        "wind_speed": wind_speed,
        "wind_direction": wind_direction,
        "data_sources": data_sources,
        "field_sources": field_sources,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "data_status": data_status,
        "missing_fields": missing_required,
        "warnings": warnings,
        "message": message,
    }
