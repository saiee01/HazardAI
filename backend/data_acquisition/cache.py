"""
Local JSON cache manager for data acquisition layer.

Stores and retrieves cached responses in data/cache/ without committing
large downloaded files into source code.
"""

import json
import logging
import time
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
CACHE_DIR = PROJECT_ROOT / "data" / "cache"


def ensure_cache_dir() -> Path:
    """Ensure the cache directory exists and return its path."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return CACHE_DIR


def get_cache_filepath(cache_name: str) -> Path:
    """Return the absolute path for a named cache file."""
    ensure_cache_dir()
    filename = cache_name if cache_name.endswith(".json") else f"{cache_name}.json"
    return CACHE_DIR / filename


def get_cached_data(cache_name: str, max_age_seconds: float | None = None) -> Any | None:
    """
    Retrieve cached data if file exists and is within max_age_seconds.

    Returns None if cache file does not exist, is corrupted, or expired.
    """
    filepath = get_cache_filepath(cache_name)
    if not filepath.exists():
        return None

    if max_age_seconds is not None:
        file_age = time.time() - filepath.stat().st_mtime
        if file_age > max_age_seconds:
            logger.info("Cache '%s' expired (age: %.1fs > max: %.1fs)", cache_name, file_age, max_age_seconds)
            return None

    try:
        with open(filepath, "r", encoding="utf-8") as f:
            data = json.load(f)
        logger.info("Loaded cached data from '%s'", filepath.name)
        return data
    except Exception as exc:
        logger.warning("Failed to read cache file '%s': %s", filepath.name, exc)
        return None


def save_cached_data(cache_name: str, data: Any) -> Path:
    """Save data to the named JSON cache file."""
    filepath = get_cache_filepath(cache_name)
    try:
        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        logger.info("Saved cache to '%s' (%d bytes)", filepath.name, filepath.stat().st_size)
    except Exception as exc:
        logger.error("Failed to write cache file '%s': %s", filepath.name, exc)
    return filepath
