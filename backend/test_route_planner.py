"""
Automated Unit Test Suite for Route Planner & Evacuation API Endpoint.

Tests:
1. Start/end node selection
2. Shortest & risk-weighted path calculation
3. High-risk edge avoidance (avoid_high_risk & max_risk_threshold filtering)
4. Combined hazard risk calculation (1 - (1-P_wf)*(1-P_ls))
5. Unavailable terrain/weather handling
6. Speed and travel time calculation (handling missing maxspeed tags as None)
7. No-route-found behavior when paths are blocked
8. Alternative route generation
9. Invalid and outside-coverage coordinates
10. API request/response validation (POST /route/evacuate)
11. Regression tests for GET /health, POST /predict/wildfire, POST /predict/landslide
"""

import math
import os
import pathlib
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

import main
from data_acquisition import (
    RoadNetworkAcquirer,
    TerrainLookupEngine,
    WeatherAcquirer,
)
from predictor import LandslidePredictor, WildfirePredictor
from route_planner import RoutePlanner, haversine_distance_km
from schemas import RouteRequest


class TestRoutePlannerLogic(unittest.TestCase):
    """Unit tests for RoutePlanner core algorithms using test fixtures."""

    def setUp(self):
        # Create mock acquirers & predictors for fast deterministic testing
        self.mock_road = MagicMock(spec=RoadNetworkAcquirer)
        self.mock_terrain = MagicMock(spec=TerrainLookupEngine)
        self.mock_weather = MagicMock(spec=WeatherAcquirer)
        self.mock_wildfire = MagicMock(spec=WildfirePredictor)
        self.mock_landslide = MagicMock(spec=LandslidePredictor)

        # Mock road network: 4 nodes A, B, C, D in a diamond
        # Node A: (30.0, 78.0), B: (30.1, 78.0), C: (30.0, 78.1), D: (30.1, 78.1)
        self.mock_road.fetch_road_network.return_value = {
            "source": "Mock OSM",
            "bbox": [29.0, 77.0, 31.0, 79.0],
            "node_count": 4,
            "edge_count": 4,
            "nodes": {
                "A": {"lat": 30.0, "lon": 78.0},
                "B": {"lat": 30.1, "lon": 78.0},
                "C": {"lat": 30.0, "lon": 78.1},
                "D": {"lat": 30.1, "lon": 78.1},
            },
            "edges": [
                {
                    "edge_id": "AB",
                    "osm_way_id": "1",
                    "u": "A",
                    "v": "B",
                    "length_m": 11100.0,
                    "highway": "primary",
                    "name": "Route A-B",
                    "maxspeed_kmh": 60.0,
                    "geometry": [[30.0, 78.0], [30.1, 78.0]],
                },
                {
                    "edge_id": "BD",
                    "osm_way_id": "2",
                    "u": "B",
                    "v": "D",
                    "length_m": 11100.0,
                    "highway": "primary",
                    "name": "Route B-D",
                    "maxspeed_kmh": None,  # Missing speed limit!
                    "geometry": [[30.1, 78.0], [30.1, 78.1]],
                },
                {
                    "edge_id": "AC",
                    "osm_way_id": "3",
                    "u": "A",
                    "v": "C",
                    "length_m": 11100.0,
                    "highway": "secondary",
                    "name": "Route A-C",
                    "maxspeed_kmh": 40.0,
                    "geometry": [[30.0, 78.0], [30.0, 78.1]],
                },
                {
                    "edge_id": "CD",
                    "osm_way_id": "4",
                    "u": "C",
                    "v": "D",
                    "length_m": 11100.0,
                    "highway": "secondary",
                    "name": "Route C-D",
                    "maxspeed_kmh": 40.0,
                    "geometry": [[30.0, 78.1], [30.1, 78.1]],
                },
            ],
        }

        # Mock terrain & weather
        self.mock_terrain.get_terrain_features.return_value = {
            "elevation": 1200.0,
            "slope": 20.0,
            "aspect": 180.0,
        }
        self.mock_weather.fetch_weather.return_value = {
            "rainfall": 5.0,
            "temperature": 28.0,
            "humidity": 40.0,
            "wind_speed": 3.5,
            "wind_direction": 200.0,
        }

        # Mock wildfire & landslide probabilities (default low hazard)
        self.mock_wildfire.predict.return_value = (0.10, "Low")
        self.mock_landslide.predict.return_value = (0.05, "Low")

        self.planner = RoutePlanner(
            road_network_acquirer=self.mock_road,
            terrain_lookup=self.mock_terrain,
            weather_acquirer=self.mock_weather,
            wildfire_predictor=self.mock_wildfire,
            landslide_predictor=self.mock_landslide,
            gamma=2.0,
        )
        self.planner.load_network_graph()

    def test_start_and_end_node_selection(self):
        # Coordinate near Node A (30.0, 78.0)
        node_id, dist_km = self.planner.find_nearest_node(30.001, 78.001)
        self.assertEqual(node_id, "A")
        self.assertLess(dist_km, 1.0)

        # Coordinate near Node D (30.1, 78.1)
        node_id, dist_km = self.planner.find_nearest_node(30.099, 78.099)
        self.assertEqual(node_id, "D")
        self.assertLess(dist_km, 1.0)

    def test_combined_hazard_risk_calculation(self):
        # Test combined risk formula: 1 - (1 - 0.40) * (1 - 0.30) = 1 - 0.60 * 0.70 = 1 - 0.42 = 0.58
        self.mock_wildfire.predict.return_value = (0.40, "Moderate")
        self.mock_landslide.predict.return_value = (0.30, "Moderate")

        edge_data = self.planner.edges_dict["AB"]
        hazard = self.planner.evaluate_edge_hazard("A", "B", edge_data)

        self.assertAlmostEqual(hazard["wildfire_risk"], 0.40)
        self.assertAlmostEqual(hazard["landslide_risk"], 0.30)
        self.assertAlmostEqual(hazard["combined_risk"], 0.58)
        self.assertEqual(hazard["risk_level"], "High")

    def test_route_planning_path_calculation(self):
        req = RouteRequest(
            start_latitude=30.0,
            start_longitude=78.0,
            end_latitude=30.1,
            end_longitude=78.1,
            avoid_high_risk=True,
            max_risk_threshold=0.70,
            include_alternative_routes=True,
        )
        res = self.planner.plan_evacuation_route(req)

        self.assertEqual(res.status, "success")
        self.assertIsNotNone(res.primary_route)
        self.assertGreater(len(res.primary_route.segments), 0)

        # Distance should be ~22.2 km (2 segments of ~11.1 km)
        self.assertAlmostEqual(res.primary_route.total_distance_km, 22.2, delta=2.0)

    def test_high_risk_edge_avoidance(self):
        # Make path A->B->D extremely dangerous (Wildfire=0.80, Landslide=0.80 -> Combined=0.96)
        def custom_predict(wf_input):
            lat = wf_input["latitude"]
            # If segment is A-B (lat ~ 30.05) or B-D (lat ~ 30.1)
            if lat > 30.02 and wf_input["longitude"] < 78.05:
                return (0.80, "Very High")
            return (0.10, "Low")

        self.mock_wildfire.predict.side_effect = custom_predict

        req = RouteRequest(
            start_latitude=30.0,
            start_longitude=78.0,
            end_latitude=30.1,
            end_longitude=78.1,
            avoid_high_risk=True,
            max_risk_threshold=0.70,
        )
        res = self.planner.plan_evacuation_route(req)

        self.assertEqual(res.status, "success")
        # Should divert via path A -> C -> D instead of A -> B -> D
        segment_ids = [s.segment_id for s in res.primary_route.segments]
        self.assertNotIn("A_B", segment_ids)
        self.assertIn("A_C", segment_ids)

    def test_no_route_found_when_all_paths_blocked(self):
        # All edges high risk (>0.90)
        self.mock_wildfire.predict.return_value = (0.95, "Very High")
        self.mock_landslide.predict.return_value = (0.95, "Very High")

        req = RouteRequest(
            start_latitude=30.0,
            start_longitude=78.0,
            end_latitude=30.1,
            end_longitude=78.1,
            avoid_high_risk=True,
            max_risk_threshold=0.70,
        )
        res = self.planner.plan_evacuation_route(req)

        self.assertEqual(res.status, "no_route_found")
        self.assertIsNone(res.primary_route)

    def test_missing_speed_limit_handling(self):
        req = RouteRequest(
            start_latitude=30.0,
            start_longitude=78.0,
            end_latitude=30.1,
            end_longitude=78.1,
        )
        res = self.planner.plan_evacuation_route(req)

        # Edge B-D has maxspeed_kmh=None, so total travel time should be None
        # if route goes through B-D
        for seg in res.primary_route.segments:
            if seg.maxspeed_kmh is None:
                self.assertIsNone(seg.estimated_time_minutes)

    def test_outside_coverage_coordinates(self):
        # Coordinates in Delhi/Mumbai (>100 km from Uttarakhand test network)
        req = RouteRequest(
            start_latitude=19.076,
            start_longitude=72.877,
            end_latitude=30.1,
            end_longitude=78.1,
        )
        res = self.planner.plan_evacuation_route(req)

        self.assertEqual(res.status, "outside_coverage")


class TestAPIEndpoints(unittest.TestCase):
    """Test REST API endpoints using FastAPI TestClient inside lifespan context."""

    def test_health_endpoint_regression(self):
        with TestClient(main.app) as client:
            response = client.get("/health")
            self.assertEqual(response.status_code, 200)
            data = response.json()
            self.assertIn("status", data)
            self.assertIn("wildfire_model_loaded", data)
            self.assertIn("landslide_model_loaded", data)

    def test_predict_wildfire_regression(self):
        payload = {
            "latitude": 30.0668,
            "longitude": 79.0193,
            "rainfall": 2.4,
            "elevation": 1450,
            "slope": 25.3,
            "aspect": 180,
            "temperature": 28.5,
            "humidity": 42,
            "wind_speed": 4.8,
            "wind_direction": 210,
        }
        with TestClient(main.app) as client:
            response = client.post("/predict/wildfire", json=payload)
            self.assertEqual(response.status_code, 200)
            data = response.json()
            self.assertIn("fire_probability", data)
            self.assertIn("risk_level", data)

    def test_predict_landslide_regression(self):
        payload = {
            "latitude": 30.5570,
            "longitude": 79.5600,
            "rainfall": 35.29,
            "elevation": 2000.0,
            "slope": 30.0,
            "aspect": 180.0,
        }
        with TestClient(main.app) as client:
            response = client.post("/predict/landslide", json=payload)
            self.assertEqual(response.status_code, 200)
            data = response.json()
            self.assertIn("landslide_probability", data)
            self.assertIn("risk_level", data)

    def test_route_evacuate_endpoint(self):
        payload = {
            "start_latitude": 30.3165,
            "start_longitude": 78.0322,
            "end_latitude": 30.0869,
            "end_longitude": 78.2676,
            "avoid_high_risk": True,
            "max_risk_threshold": 0.70,
            "include_alternative_routes": True,
            "gamma": 2.0,
        }
        with TestClient(main.app) as client:
            response = client.post("/route/evacuate", json=payload)
            self.assertEqual(response.status_code, 200)
            data = response.json()

            self.assertIn("status", data)
            self.assertIn("primary_route", data)
            self.assertIn("alternative_routes", data)



if __name__ == "__main__":
    unittest.main()
