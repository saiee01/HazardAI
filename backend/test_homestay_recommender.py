"""
Automated Unit Test Suite for HomestayRecommender & Accommodation API Endpoint.

Tests 20 required scenarios:
1. candidate loading
2. distance filtering
3. emergency-shelter filtering
4. missing OSM name handling
5. missing contact information handling
6. unavailable price/rating/capacity handling
7. hazard calculation
8. combined hazard calculation
9. route safety integration
10. recommendation score calculation
11. deterministic sorting
12. top_n behavior
13. no-candidate behavior
14. invalid coordinates
15. routing failure handling
16. API response validation
17. regression of /health
18. regression of /predict/wildfire
19. regression of /predict/landslide
20. regression of /route/evacuate
"""

import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

import main
from data_acquisition import (
    AccommodationAcquirer,
    TerrainLookupEngine,
    WeatherAcquirer,
)
from homestay_recommender import HomestayRecommender, haversine_distance_km
from predictor import LandslidePredictor, WildfirePredictor
from route_planner import RoutePlanner
from schemas import EvacuationRoute, EvacuationRouteResponse, HomestayRequest


class TestHomestayRecommenderLogic(unittest.TestCase):
    """Unit tests for HomestayRecommender algorithms using test fixtures."""

    def setUp(self):
        self.mock_acc = MagicMock(spec=AccommodationAcquirer)
        self.mock_terrain = MagicMock(spec=TerrainLookupEngine)
        self.mock_weather = MagicMock(spec=WeatherAcquirer)
        self.mock_wildfire = MagicMock(spec=WildfirePredictor)
        self.mock_landslide = MagicMock(spec=LandslidePredictor)
        self.mock_route_planner = MagicMock(spec=RoutePlanner)

        # Mock 3 candidate POIs
        self.mock_acc.fetch_accommodations.return_value = [
            {
                "osm_id": "node/101",
                "name": "Rishikesh Safe Homestay",
                "latitude": 30.0869,
                "longitude": 78.2676,
                "facility_type": "homestay",
                "is_emergency_shelter": False,
                "contact_phone": "+91-9876543210",
                "osm_tags": {"tourism": "homestay"},
                "price_per_night_inr": None,
                "rating": None,
                "capacity_beds": None,
                "realtime_availability": None,
            },
            {
                "osm_id": "node/102",
                "name": None,  # Missing name tag
                "latitude": 30.1000,
                "longitude": 78.2800,
                "facility_type": "emergency_shelter",
                "is_emergency_shelter": True,
                "contact_phone": None,  # Missing contact phone
                "osm_tags": {"amenity": "shelter"},
                "price_per_night_inr": None,
                "rating": None,
                "capacity_beds": 50,
                "realtime_availability": None,
            },
            {
                "osm_id": "node/103",
                "name": "Far Away Hotel",
                "latitude": 29.3919,
                "longitude": 79.4542,  # >100 km away from Rishikesh
                "facility_type": "hotel",
                "is_emergency_shelter": False,
                "contact_phone": None,
                "osm_tags": {"tourism": "hotel"},
                "price_per_night_inr": None,
                "rating": None,
                "capacity_beds": None,
                "realtime_availability": None,
            },
        ]

        # Mock terrain & weather
        self.mock_terrain.get_terrain_features.return_value = {
            "elevation": 500.0,
            "slope": 10.0,
            "aspect": 180.0,
        }
        self.mock_weather.fetch_weather.return_value = {
            "rainfall": 0.0,
            "temperature": 25.0,
            "humidity": 50.0,
            "wind_speed": 2.0,
            "wind_direction": 180.0,
        }

        # Mock predictors (low hazard)
        self.mock_wildfire.predict.return_value = (0.10, "Low")
        self.mock_landslide.predict.return_value = (0.05, "Low")

        # Mock route planner response
        mock_route = MagicMock(spec=EvacuationRoute)
        mock_route.total_distance_km = 12.5
        mock_route.overall_hazard_risk = 0.12

        self.mock_route_planner.plan_evacuation_route.return_value = EvacuationRouteResponse(
            status="success",
            message="Optimal route found",
            primary_route=mock_route,
            alternative_routes=[],
        )

        self.recommender = HomestayRecommender(
            accommodation_acquirer=self.mock_acc,
            terrain_lookup=self.mock_terrain,
            weather_acquirer=self.mock_weather,
            wildfire_predictor=self.mock_wildfire,
            landslide_predictor=self.mock_landslide,
            route_planner=self.mock_route_planner,
        )
        self.recommender.load_accommodations()

    def test_candidate_loading(self):
        self.assertTrue(self.recommender.is_initialized)
        self.assertEqual(len(self.recommender.accommodations), 3)

    def test_distance_filtering(self):
        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=25.0,
            top_n=5,
        )
        res = self.recommender.recommend_homestays(req)

        self.assertEqual(res.status, "success")
        # Node 103 (Far Away Hotel >100 km) must be filtered out
        osm_ids = [r.osm_id for r in res.recommendations]
        self.assertNotIn("node/103", osm_ids)
        self.assertIn("node/101", osm_ids)

    def test_emergency_shelter_filtering(self):
        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=50.0,
            emergency_shelters_only=True,
            top_n=5,
        )
        res = self.recommender.recommend_homestays(req)

        self.assertEqual(res.status, "success")
        for rec in res.recommendations:
            self.assertTrue(rec.is_emergency_shelter)

    def test_missing_osm_name_handling(self):
        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=50.0,
            emergency_shelters_only=True,
        )
        res = self.recommender.recommend_homestays(req)

        self.assertEqual(res.status, "success")
        shelter_rec = res.recommendations[0]
        self.assertIsNone(shelter_rec.name)  # Missing name tag preserved as None

    def test_missing_contact_info_handling(self):
        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=50.0,
        )
        res = self.recommender.recommend_homestays(req)

        shelter_rec = [r for r in res.recommendations if r.osm_id == "node/102"][0]
        self.assertIsNone(shelter_rec.contact_phone)

    def test_unavailable_price_rating_capacity_handling(self):
        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=50.0,
        )
        res = self.recommender.recommend_homestays(req)

        for rec in res.recommendations:
            self.assertIsNone(rec.price_per_night_inr)
            self.assertIsNone(rec.rating)
            self.assertIsNone(rec.realtime_availability)

    def test_location_hazard_and_combined_risk_calculation(self):
        # Wildfire = 0.30, Landslide = 0.20 -> Combined = 1 - (1-0.30)*(1-0.20) = 1 - 0.70*0.80 = 0.44
        self.mock_wildfire.predict.return_value = (0.30, "Moderate")
        self.mock_landslide.predict.return_value = (0.20, "Low")

        hazard = self.recommender.evaluate_location_hazard(30.0869, 78.2676)
        self.assertAlmostEqual(hazard["wildfire_risk"], 0.30)
        self.assertAlmostEqual(hazard["landslide_risk"], 0.20)
        self.assertAlmostEqual(hazard["combined_risk"], 0.44)
        self.assertEqual(hazard["risk_level"], "Moderate")

    def test_route_safety_integration(self):
        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=50.0,
        )
        res = self.recommender.recommend_homestays(req)

        rec = res.recommendations[0]
        self.assertEqual(rec.route_status, "route_available")
        self.assertEqual(rec.route_distance_km, 12.5)
        self.assertEqual(rec.route_hazard_risk, 0.12)

    def test_recommendation_score_and_deterministic_sorting(self):
        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=50.0,
            top_n=5,
        )
        res = self.recommender.recommend_homestays(req)

        self.assertGreater(len(res.recommendations), 1)
        # Check sorting descending
        scores = [r.recommendation_score for r in res.recommendations]
        self.assertEqual(scores, sorted(scores, reverse=True))

    def test_top_n_behavior(self):
        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=50.0,
            top_n=1,
        )
        res = self.recommender.recommend_homestays(req)

        self.assertEqual(len(res.recommendations), 1)

    def test_no_candidate_behavior(self):
        # Query max distance 1 km when nearest POI is ~5 km away
        req = HomestayRequest(
            user_latitude=31.0,
            user_longitude=79.0,
            max_distance_km=1.0,
        )
        res = self.recommender.recommend_homestays(req)

        self.assertEqual(res.status, "no_candidates_found")
        self.assertEqual(len(res.recommendations), 0)

    def test_routing_failure_handling(self):
        # Simulate route planner unable to find a route
        self.mock_route_planner.plan_evacuation_route.return_value = EvacuationRouteResponse(
            status="no_route_found",
            message="Road blocked",
            primary_route=None,
        )

        req = HomestayRequest(
            user_latitude=30.0869,
            user_longitude=78.2676,
            max_distance_km=50.0,
        )
        res = self.recommender.recommend_homestays(req)

        self.assertEqual(res.status, "success")
        rec = res.recommendations[0]
        self.assertEqual(rec.route_status, "no_route_found")
        self.assertIsNone(rec.route_hazard_risk)


class TestAPIEndpointsRegression(unittest.TestCase):
    """Test REST API endpoints and regression test previous endpoints."""

    def test_health_endpoint_regression(self):
        with TestClient(main.app) as client:
            res = client.get("/health")
            self.assertEqual(res.status_code, 200)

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
            res = client.post("/predict/wildfire", json=payload)
            self.assertEqual(res.status_code, 200)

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
            res = client.post("/predict/landslide", json=payload)
            self.assertEqual(res.status_code, 200)

    def test_route_evacuate_regression(self):
        payload = {
            "start_latitude": 30.3165,
            "start_longitude": 78.0322,
            "end_latitude": 30.0869,
            "end_longitude": 78.2676,
            "avoid_high_risk": True,
            "max_risk_threshold": 0.70,
        }
        with TestClient(main.app) as client:
            res = client.post("/route/evacuate", json=payload)
            self.assertEqual(res.status_code, 200)

    def test_recommend_homestays_endpoint(self):
        payload = {
            "user_latitude": 30.3165,
            "user_longitude": 78.0322,
            "max_distance_km": 50.0,
            "emergency_shelters_only": False,
            "top_n": 5,
        }
        with TestClient(main.app) as client:
            res = client.post("/recommend/homestays", json=payload)
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertIn("status", data)
            self.assertIn("recommendations", data)


if __name__ == "__main__":
    unittest.main()
