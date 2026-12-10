"""
Automated Unit Test Suite for Data Acquisition Layer.

Tests:
1. OSM Road Network parsing and acquisition (mocked HTTP)
2. OSM Accommodation/Shelter parsing and acquisition (mocked HTTP)
3. Open-Meteo Weather parsing and acquisition (mocked HTTP)
4. Terrain lookup using scipy cKDTree on repository dataset
5. Strict non-fabrication of missing fields (price, rating, speed limits)
6. Error handling for network timeouts & invalid data
7. Local cache reading and writing
"""

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

import httpx

from data_acquisition import (
    AccommodationAcquirer,
    RoadNetworkAcquirer,
    TerrainLookupEngine,
    WeatherAcquirer,
    get_cached_data,
    save_cached_data,
)
from data_acquisition.accommodations import AccommodationAcquisitionError
from data_acquisition.road_network import RoadAcquisitionError, calculate_geometry_length_m
from data_acquisition.weather import WeatherAPIError


class TestCacheModule(unittest.TestCase):
    """Test local cache save and load functionality."""

    def test_cache_save_and_load(self):
        test_key = "unittest_cache_test_key"
        test_data = {"status": "ok", "items": [1, 2, 3]}

        # Save to cache
        filepath = save_cached_data(test_key, test_data)
        self.assertTrue(filepath.exists())

        # Read from cache
        loaded = get_cached_data(test_key)
        self.assertEqual(loaded, test_data)

        # Cleanup
        if filepath.exists():
            os.remove(filepath)

    def test_cache_expiration(self):
        test_key = "unittest_expired_test_key"
        test_data = {"test": 123}
        filepath = save_cached_data(test_key, test_data)

        # Max age 0.001s should expire immediately
        loaded = get_cached_data(test_key, max_age_seconds=0.0001)
        self.assertIsNone(loaded)

        if filepath.exists():
            os.remove(filepath)


class TestTerrainLookupEngine(unittest.TestCase):
    """Test spatial nearest-neighbor terrain lookup using scipy cKDTree."""

    @classmethod
    def setUpClass(cls):
        cls.engine = TerrainLookupEngine()

    def test_engine_initialization(self):
        self.assertTrue(self.engine.is_initialized)
        self.assertIsNotNone(self.engine.df)

    def test_valid_coordinate_lookup(self):
        # Query Dehradun region coordinates (30.3165, 78.0322)
        result = self.engine.get_terrain_features(30.3165, 78.0322, max_distance_km=50.0)

        self.assertIsNotNone(result)
        self.assertIn("elevation", result)
        self.assertIn("slope", result)
        self.assertIn("aspect", result)
        self.assertIn("distance_km", result)

        self.assertIsInstance(result["elevation"], float)
        self.assertIsInstance(result["slope"], float)
        self.assertIsInstance(result["aspect"], float)
        self.assertGreater(result["elevation"], 0.0)
        self.assertGreaterEqual(result["slope"], 0.0)

    def test_out_of_bounds_coordinate_lookup(self):
        # Query coordinate far away from Uttarakhand (e.g., Mumbai lat/lon 19.0760, 72.8777)
        result = self.engine.get_terrain_features(19.0760, 72.8777, max_distance_km=25.0)

        # Should return None because nearest Uttarakhand point is >25 km away
        self.assertIsNone(result)

    def test_strict_non_fabrication(self):
        # Result must contain real dataset values, no fake default values injected
        result = self.engine.get_terrain_features(30.0668, 79.0193)
        self.assertIsNotNone(result)
        # Ensure returned lat/lon matched real data points
        self.assertIn("matched_latitude", result)
        self.assertIn("matched_longitude", result)


class TestWeatherAcquirer(unittest.TestCase):
    """Test Open-Meteo weather data acquisition."""

    def setUp(self):
        self.acquirer = WeatherAcquirer(timeout=5.0)

    @patch("httpx.Client.get")
    def test_successful_weather_fetch(self, mock_get):
        # Mock Open-Meteo JSON response
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "current": {
                "time": "2026-09-22T15:00",
                "temperature_2m": 24.5,
                "relative_humidity_2m": 65.0,
                "rain": 1.2,
                "wind_speed_10m": 14.4,  # 14.4 km/h = 4.0 m/s
                "wind_direction_10m": 180.0,
            }
        }
        mock_get.return_value = mock_response

        res = self.acquirer.fetch_weather(30.0668, 79.0193)

        self.assertEqual(res["latitude"], 30.0668)
        self.assertEqual(res["longitude"], 79.0193)
        self.assertEqual(res["rainfall"], 1.2)
        self.assertEqual(res["temperature"], 24.5)
        self.assertEqual(res["humidity"], 65.0)
        self.assertEqual(res["wind_speed"], 4.0)  # 14.4 / 3.6 = 4.0
        self.assertEqual(res["wind_direction"], 180.0)
        self.assertEqual(res["source"], "Open-Meteo API")

    @patch("httpx.Client.get")
    def test_missing_weather_fields(self, mock_get):
        # Mock Open-Meteo missing 'current' field
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {"hourly": {}}
        mock_get.return_value = mock_response

        # Must raise WeatherAPIError rather than returning fake default numbers
        with self.assertRaises(WeatherAPIError):
            self.acquirer.fetch_weather(30.0, 79.0)

    @patch("httpx.Client.get")
    def test_weather_api_http_error(self, mock_get):
        mock_get.side_effect = httpx.HTTPError("Service Unavailable")

        with self.assertRaises(WeatherAPIError):
            self.acquirer.fetch_weather(30.0, 79.0)


class TestRoadNetworkAcquirer(unittest.TestCase):
    """Test OSM Road Network acquisition and parsing."""

    def setUp(self):
        self.acquirer = RoadNetworkAcquirer(timeout=5.0)

    def test_geometry_length_calculation(self):
        # 1 degree lat diff at equator ~ 111,000 meters
        geom = [[0.0, 0.0], [1.0, 0.0]]
        length_m = calculate_geometry_length_m(geom)
        self.assertAlmostEqual(length_m, 111195.0, delta=1000.0)

    def test_overpass_parsing_preserves_attributes_and_nulls(self):
        mock_overpass_json = {
            "elements": [
                {"type": "node", "id": 101, "lat": 30.0, "lon": 78.0},
                {"type": "node", "id": 102, "lat": 30.1, "lon": 78.0},
                {
                    "type": "way",
                    "id": 501,
                    "nodes": [101, 102],
                    "tags": {
                        "highway": "primary",
                        "name": "NH-58 Rishikesh Road",
                        # Notice maxspeed tag is omitted
                    },
                },
            ]
        }

        parsed = self.acquirer.parse_overpass_response(mock_overpass_json)

        self.assertEqual(parsed["node_count"], 2)
        self.assertEqual(parsed["edge_count"], 1)

        edge = parsed["edges"][0]
        self.assertEqual(edge["highway"], "primary")
        self.assertEqual(edge["name"], "NH-58 Rishikesh Road")
        self.assertGreater(edge["length_m"], 0.0)
        # Verify maxspeed is None (NOT hardcoded to default 50 or 60!)
        self.assertIsNone(edge["maxspeed_kmh"])

    @patch("httpx.Client.post")
    def test_overpass_api_network_failure(self, mock_post):
        mock_post.side_effect = httpx.HTTPError("Network Error")

        # When network fails and no local cache exists, raises RoadAcquisitionError
        with patch("data_acquisition.road_network.get_cached_data", return_value=None):
            with self.assertRaises(RoadAcquisitionError):
                self.acquirer.fetch_road_network(force_refresh=True)


class TestAccommodationAcquirer(unittest.TestCase):
    """Test OSM Accommodation & Shelter POI acquisition."""

    def setUp(self):
        self.acquirer = AccommodationAcquirer(timeout=5.0)

    def test_overpass_parsing_preserves_null_fields(self):
        mock_overpass_json = {
            "elements": [
                {
                    "type": "node",
                    "id": 1001,
                    "lat": 30.32,
                    "lon": 78.04,
                    "tags": {
                        "tourism": "homestay",
                        "name": "Garhwal Homestay",
                        "phone": "+91-9876543210",
                    },
                },
                {
                    "type": "node",
                    "id": 1002,
                    "lat": 30.55,
                    "lon": 79.56,
                    "tags": {
                        "amenity": "shelter",
                        "shelter_type": "weather_shelter",
                    },
                },
            ]
        }

        parsed = self.acquirer.parse_overpass_response(mock_overpass_json)
        self.assertEqual(len(parsed), 2)

        homestay = parsed[0]
        self.assertEqual(homestay["name"], "Garhwal Homestay")
        self.assertEqual(homestay["facility_type"], "homestay")
        self.assertFalse(homestay["is_emergency_shelter"])
        self.assertEqual(homestay["contact_phone"], "+91-9876543210")

        # Verify commercial fields are strictly None (NOT fabricated!)
        self.assertIsNone(homestay["price_per_night_inr"])
        self.assertIsNone(homestay["rating"])
        self.assertIsNone(homestay["realtime_availability"])

        shelter = parsed[1]
        self.assertTrue(shelter["is_emergency_shelter"])
        self.assertEqual(shelter["facility_type"], "emergency_shelter")
        self.assertIsNone(shelter["name"])  # Missing name tag preserved as None

    @patch("httpx.Client.post")
    def test_accommodation_api_network_failure(self, mock_post):
        mock_post.side_effect = httpx.HTTPError("Connection Timeout")

        with patch("data_acquisition.accommodations.get_cached_data", return_value=None):
            with self.assertRaises(AccommodationAcquisitionError):
                self.acquirer.fetch_accommodations(force_refresh=True)


if __name__ == "__main__":
    unittest.main()
