"""
Unit & Integration Tests for Centralized Environmental Data Service
and Coordinate/Model Validation.
"""

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import main
from data_acquisition.environmental import (
    calculate_aspect_deg,
    calculate_slope_deg,
    extract_24h_rainfall_mm,
    fetch_environmental_data,
)


class TestDEMCalculations(unittest.TestCase):
    """Test DEM slope & aspect calculations using Horn's 3x3 method."""

    def test_flat_terrain_has_zero_slope_and_aspect(self):
        z = [500.0] * 9
        self.assertEqual(calculate_slope_deg(z, 100.0, 100.0), 0.0)
        self.assertEqual(calculate_aspect_deg(z, 100.0, 100.0), 0.0)

    def test_east_facing_slope(self):
        # Elevation decreases from West (left col=200) to East (right col=100)
        # across 2*100m = 200m -> dz_dx = -0.5 -> slope = atan(0.5) ~ 26.57 deg, aspect = 90 deg (East)
        z = [
            200.0, 150.0, 100.0,
            200.0, 150.0, 100.0,
            200.0, 150.0, 100.0,
        ]
        slope = calculate_slope_deg(z, 100.0, 100.0)
        aspect = calculate_aspect_deg(z, 100.0, 100.0)
        self.assertAlmostEqual(slope, 26.57, delta=0.1)
        self.assertAlmostEqual(aspect, 90.0, delta=0.1)

    def test_south_facing_slope(self):
        # Elevation decreases from North (top row=200) to South (bottom row=100) -> aspect = 180 deg (South)
        z = [
            200.0, 200.0, 200.0,
            150.0, 150.0, 150.0,
            100.0, 100.0, 100.0,
        ]
        slope = calculate_slope_deg(z, 100.0, 100.0)
        aspect = calculate_aspect_deg(z, 100.0, 100.0)
        self.assertAlmostEqual(slope, 26.57, delta=0.1)
        self.assertAlmostEqual(aspect, 180.0, delta=0.1)

    def test_west_facing_slope(self):
        # Elevation decreases from East (200) to West (100) -> aspect = 270 deg (West)
        z = [
            100.0, 150.0, 200.0,
            100.0, 150.0, 200.0,
            100.0, 150.0, 200.0,
        ]
        aspect = calculate_aspect_deg(z, 100.0, 100.0)
        self.assertAlmostEqual(aspect, 270.0, delta=0.1)


class TestRainfallExtraction(unittest.TestCase):
    """Test trailing 24h precipitation extraction."""

    def test_trailing_24h_sum(self):
        times = [f"2026-12-05T{h:02d}:00" for h in range(24)] + [f"2026-12-06T{h:02d}:00" for h in range(24)]
        precips = [0.0] * 24 + [1.5] * 10 + [0.0] * 14
        forecast = {
            "current": {"time": "2026-12-06T09:30"},
            "hourly": {"time": times, "precipitation": precips},
        }
        val, src = extract_24h_rainfall_mm(forecast)
        # Hours 00..09 on Dec 06 (10 hours * 1.5 mm) + 14 hours on Dec 05 (0.0) = 15.0 mm
        self.assertAlmostEqual(val, 15.0, places=2)
        self.assertIn("24h", src)


class TestEnvironmentalEndpointAndValidation(unittest.TestCase):
    """Test /environmental-data and /predict/* validation and failure modes."""

    @classmethod
    def setUpClass(cls):
        cls.client_cm = TestClient(main.app)
        cls.client = cls.client_cm.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client_cm.__exit__(None, None, None)

    def test_reject_invalid_global_coordinates(self):
        r = self.client.post(
            "/environmental-data",
            json={"latitude": 95.0, "longitude": 78.0, "hazard_type": "landslide"},
        )
        self.assertEqual(r.status_code, 422)

    def test_reject_outside_india_coordinates(self):
        r = self.client.post(
            "/environmental-data",
            json={"latitude": 51.5074, "longitude": -0.1278, "hazard_type": "landslide"},
        )
        self.assertEqual(r.status_code, 422)

    @patch("data_acquisition.environmental.identify_location")
    @patch("data_acquisition.environmental.fetch_terrain_metrics")
    @patch("data_acquisition.environmental.fetch_meteorological_data")
    def test_five_and_six_decimal_coordinate_preservation(self, mock_meteo, mock_terrain, mock_loc):
        mock_loc.return_value = {"location_name": "Etawah, Uttar Pradesh", "state_name": "Uttar Pradesh", "source": "Nominatim"}
        mock_terrain.return_value = {"elevation": 142.0, "slope": 1.22, "aspect": 273.4, "source": "Copernicus DEM"}
        mock_meteo.return_value = {
            "rainfall": 2.5, "rainfall_source": "Open-Meteo 24h",
            "temperature": 23.0, "humidity": 65.0, "wind_speed": 1.7, "wind_direction": 248.0,
            "observation_time": "2026-12-06T10:30", "source": "Open-Meteo",
        }
        r = self.client.post(
            "/environmental-data",
            json={"latitude": 26.79269, "longitude": 78.54481, "hazard_type": "wildfire"},
        )
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["latitude"], 26.79269)
        self.assertEqual(data["longitude"], 78.54481)
        self.assertEqual(data["data_status"], "success")
        self.assertTrue(data["within_india"])
        self.assertTrue(data["within_validated_model_domain"])

    @patch("data_acquisition.environmental.identify_location", side_effect=Exception("Timeout"))
    @patch("data_acquisition.environmental.fetch_terrain_metrics", side_effect=Exception("DEM Down"))
    @patch("data_acquisition.environmental.fetch_meteorological_data", side_effect=Exception("Weather Down"))
    def test_api_failure_returns_error_without_fake_values(self, _m, _t, _l):
        data = fetch_environmental_data(26.79269, 78.54481, "wildfire")
        self.assertEqual(data["data_status"], "error")
        self.assertIsNone(data["elevation"])
        self.assertIsNone(data["slope"])
        self.assertIsNone(data["aspect"])
        self.assertIsNone(data["rainfall"])
        self.assertIsNone(data["temperature"])

    def test_predict_landslide_with_5_decimal_coords_and_domain_warning(self):
        # Inside India (Uttarakhand & Maharashtra) - both supported by National Model
        r_uk = self.client.post(
            "/predict/landslide",
            json={"latitude": 30.31651, "longitude": 78.03221, "rainfall": 35.0, "elevation": 650.0, "slope": 15.0, "aspect": 180.0},
        )
        self.assertEqual(r_uk.status_code, 200)
        self.assertTrue(r_uk.json()["within_validated_domain"])
        self.assertIsNone(r_uk.json()["warning"])

        r_mum = self.client.post(
            "/predict/landslide",
            json={"latitude": 19.07601, "longitude": 72.87771, "rainfall": 0.0, "elevation": 6.0, "slope": 0.1, "aspect": 225.0},
        )
        self.assertEqual(r_mum.status_code, 200)
        self.assertTrue(r_mum.json()["within_validated_domain"])
        self.assertIsNone(r_mum.json()["warning"])

        # Outside India
        r_out = self.client.post(
            "/predict/landslide",
            json={"latitude": 51.5074, "longitude": -0.1278, "rainfall": 0.0, "elevation": 10.0, "slope": 1.0, "aspect": 90.0},
        )
        self.assertEqual(r_out.status_code, 200)
        self.assertFalse(r_out.json()["within_validated_domain"])
        self.assertIsNotNone(r_out.json()["warning"])


if __name__ == "__main__":
    unittest.main()
