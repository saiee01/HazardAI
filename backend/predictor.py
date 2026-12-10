"""
Predictors for the multi-hazard prediction API.

Both predictors load existing trained Random Forest models.
Neither predictor retrains or modifies a model.
"""

import logging
from pathlib import Path

import joblib
import pandas as pd

logger = logging.getLogger(__name__)


# ============================================================
# RISK CLASSIFICATION
# ============================================================

def classify_risk(probability: float) -> str:
    """Apply the prototype probability thresholds used by both models."""

    if probability < 0.25:
        return "Low"
    elif probability < 0.50:
        return "Moderate"
    elif probability < 0.75:
        return "High"
    else:
        return "Very High"


# ============================================================
# WILDFIRE
# ============================================================

WILDFIRE_FEATURE_NAMES = [
    "latitude",
    "longitude",
    "rainfall",
    "elevation",
    "slope",
    "aspect",
    "temperature",
    "humidity",
    "wind_speed",
    "wind_direction",
]


class WildfirePredictor:
    """Loads and runs inference using the existing wildfire model."""

    def __init__(self, model_path: Path) -> None:
        self._model = None
        self._model_path = model_path
        self._model_loaded = False
        self._load_model()

    def _load_model(self) -> None:
        if not self._model_path.exists():
            raise RuntimeError(
                f"Wildfire model not found: {self._model_path}"
            )

        logger.info("Loading wildfire model: %s", self._model_path)
        self._model = joblib.load(self._model_path)
        self._model_loaded = True

        logger.info(
            "Wildfire model loaded: %s",
            type(self._model).__name__,
        )

    @property
    def is_loaded(self) -> bool:
        return self._model_loaded

    @property
    def model_type(self) -> str:
        return (
            type(self._model).__name__
            if self._model is not None
            else "Unknown"
        )

    def predict(self, input_data: dict) -> tuple[float, str]:
        if not self._model_loaded or self._model is None:
            raise RuntimeError("Wildfire model is not loaded.")

        df = pd.DataFrame(
            [input_data],
            columns=WILDFIRE_FEATURE_NAMES,
        )

        probability = float(
            self._model.predict_proba(df)[0][1]
        )

        return probability, classify_risk(probability)


# ============================================================
# LANDSLIDE
# ============================================================

LANDSLIDE_FEATURE_NAMES = [
    "latitude",
    "longitude",
    "rainfall",
    "elevation",
    "slope",
    "aspect",
]


class LandslidePredictor:
    """Loads and runs inference using the existing landslide model."""

    def __init__(self, model_path: Path) -> None:
        self._model = None
        self._model_path = model_path
        self._model_loaded = False
        self._load_model()

    def _load_model(self) -> None:
        if not self._model_path.exists():
            raise RuntimeError(
                f"Landslide model not found: {self._model_path}"
            )

        logger.info("Loading landslide model: %s", self._model_path)
        self._model = joblib.load(self._model_path)
        self._model_loaded = True

        logger.info(
            "Landslide model loaded: %s",
            type(self._model).__name__,
        )

    @property
    def is_loaded(self) -> bool:
        return self._model_loaded

    @property
    def model_type(self) -> str:
        return (
            type(self._model).__name__
            if self._model is not None
            else "Unknown"
        )

    def predict(self, input_data: dict) -> tuple[float, str]:
        if not self._model_loaded or self._model is None:
            raise RuntimeError("Landslide model is not loaded.")

        df = pd.DataFrame(
            [input_data],
            columns=LANDSLIDE_FEATURE_NAMES,
        )

        probability = float(
            self._model.predict_proba(df)[0][1]
        )

        return probability, classify_risk(probability)
