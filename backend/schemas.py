"""
Pydantic schemas for the multi-hazard prediction API.

The wildfire and landslide models are pre-trained Random Forest
classifiers. These schemas define the inference inputs and outputs.
"""

from typing import Any, Literal
from pydantic import BaseModel, Field



# ============================================================
# WILDFIRE
# ============================================================

class WildfireInput(BaseModel):
    """The 10 features expected by the trained wildfire model."""

    latitude: float = Field(..., ge=-90.0, le=90.0, description="Geographic latitude in decimal degrees")
    longitude: float = Field(..., ge=-180.0, le=180.0, description="Geographic longitude in decimal degrees")
    rainfall: float = Field(..., ge=0.0, description="Rainfall in mm")
    elevation: float = Field(..., description="Elevation above sea level in metres")
    slope: float = Field(..., ge=0.0, le=90.0, description="Terrain slope in degrees")
    aspect: float = Field(..., ge=0.0, le=360.0, description="Terrain aspect in degrees")
    temperature: float = Field(..., description="Temperature in Celsius")
    humidity: float = Field(..., ge=0.0, le=100.0, description="Relative humidity in percent")
    wind_speed: float = Field(..., ge=0.0, description="Wind speed in m/s")
    wind_direction: float = Field(..., ge=0.0, le=360.0, description="Wind direction in degrees")

    model_config = {
        "json_schema_extra": {
            "example": {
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
        }
    }


class WildfirePrediction(BaseModel):
    """Wildfire probability and prototype risk classification."""

    fire_probability: float = Field(..., ge=0.0, le=1.0)
    risk_level: str
    model_version: str = "RandomForestClassifier v1.0.0-national (All India)"
    geographical_scope: str = "All India (National Random Forest Model)"
    within_validated_domain: bool = True
    state_name: str | None = None
    warning: str | None = None


# ============================================================
# LANDSLIDE
# ============================================================

class LandslideInput(BaseModel):
    """The 6 features expected by the trained landslide model."""

    latitude: float = Field(..., ge=-90.0, le=90.0, description="Geographic latitude in decimal degrees")
    longitude: float = Field(..., ge=-180.0, le=180.0, description="Geographic longitude in decimal degrees")
    rainfall: float = Field(..., ge=0.0, description="Rainfall in mm")
    elevation: float = Field(..., description="Elevation above sea level in metres")
    slope: float = Field(..., ge=0.0, le=90.0, description="Terrain slope in degrees")
    aspect: float = Field(..., ge=0.0, le=360.0, description="Terrain aspect in degrees")

    model_config = {
        "json_schema_extra": {
            "example": {
                "latitude": 30.5570,
                "longitude": 79.5600,
                "rainfall": 35.29,
                "elevation": 2000.0,
                "slope": 30.0,
                "aspect": 180.0,
            }
        }
    }


class LandslidePrediction(BaseModel):
    """Landslide probability and prototype risk classification."""

    landslide_probability: float = Field(..., ge=0.0, le=1.0)
    risk_level: str
    model_version: str = "RandomForestClassifier v1.0.0-national (All India)"
    geographical_scope: str = "All India (National Random Forest Model)"
    within_validated_domain: bool = True
    state_name: str | None = None
    warning: str | None = None


# ============================================================
# ENVIRONMENTAL DATA SERVICE
# ============================================================

class EnvironmentalDataRequest(BaseModel):
    """Request payload for real-time environmental and terrain data retrieval."""

    latitude: float = Field(..., ge=-90.0, le=90.0, description="Geographic latitude in decimal degrees")
    longitude: float = Field(..., ge=-180.0, le=180.0, description="Geographic longitude in decimal degrees")
    hazard_type: Literal["landslide", "wildfire", "all"] = Field(
        "all",
        description="Target hazard page ('landslide', 'wildfire', or 'all')",
    )

    model_config = {
        "json_schema_extra": {
            "example": {
                "latitude": 26.79269,
                "longitude": 78.54481,
                "hazard_type": "landslide",
            }
        }
    }


class EnvironmentalDataResponse(BaseModel):
    """Real-time environmental, terrain, meteorological, and location data response."""

    latitude: float
    longitude: float
    within_india: bool
    within_validated_model_domain: bool
    location_name: str | None = None
    state_name: str | None = None
    rainfall: float | None = None
    elevation: float | None = None
    slope: float | None = None
    aspect: float | None = None
    temperature: float | None = None
    humidity: float | None = None
    wind_speed: float | None = None
    wind_direction: float | None = None
    data_sources: dict[str, str] = Field(default_factory=dict)
    field_sources: dict[str, str] = Field(default_factory=dict)
    fetched_at: str
    data_status: str
    missing_fields: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    message: str | None = None


# ============================================================
# HEALTH
# ============================================================

class HealthResponse(BaseModel):
    """Health status of the multi-hazard backend."""

    status: str
    wildfire_model_loaded: bool
    landslide_model_loaded: bool
    wildfire_model_type: str
    landslide_model_type: str


# ============================================================
# DYNAMIC ROUTE PLANNING
# ============================================================

class RouteRequest(BaseModel):
    """Input payload for dynamic evacuation route planning."""

    start_latitude: float = Field(..., description="Evacuation origin latitude in decimal degrees")
    start_longitude: float = Field(..., description="Evacuation origin longitude in decimal degrees")
    end_latitude: float = Field(..., description="Safe destination latitude in decimal degrees")
    end_longitude: float = Field(..., description="Safe destination longitude in decimal degrees")
    avoid_high_risk: bool = Field(True, description="Filter out road segments exceeding max_risk_threshold")
    max_risk_threshold: float = Field(0.70, ge=0.0, le=1.0, description="Maximum allowed hazard risk threshold")
    include_alternative_routes: bool = Field(True, description="Whether to generate distinct alternative routes")
    gamma: float = Field(2.0, ge=0.0, description="Risk weighting parameter gamma for edge cost calculation")

    model_config = {
        "json_schema_extra": {
            "example": {
                "start_latitude": 30.3165,
                "start_longitude": 78.0322,
                "end_latitude": 30.0869,
                "end_longitude": 78.2676,
                "avoid_high_risk": True,
                "max_risk_threshold": 0.70,
                "include_alternative_routes": True,
                "gamma": 2.0,
            }
        }
    }


class NavigationStep(BaseModel):
    """Individual turn-by-turn navigation maneuver step."""

    step_number: int
    instruction: str
    road_name: str | None = None
    distance_km: float
    duration_minutes: float | None = None
    maneuver_type: str = "continue"
    maneuver_modifier: str | None = None
    location: list[float] = Field(default_factory=list)  # [latitude, longitude]


class RouteSegment(BaseModel):
    """Detailed hazard evaluation for a single road segment."""

    segment_id: str
    u: str
    v: str
    name: str | None = None
    highway: str
    distance_km: float
    estimated_time_minutes: float | None = None
    maxspeed_kmh: float | None = None
    wildfire_risk: float | None = None
    landslide_risk: float | None = None
    combined_risk: float | None = None
    risk_level: str
    geometry: list[list[float]]


class EvacuationRoute(BaseModel):
    """Calculated evacuation path with distance, risk score, road geometry, and turn-by-turn steps."""

    route_id: str
    route_name: str | None = None
    routing_provider: str = "OpenStreetMap Road Network (OSRM Engine)"
    total_distance_km: float
    estimated_time_minutes: float | None = None
    overall_hazard_risk: float
    overall_risk_level: str
    has_hazard_warnings: bool
    path_coordinates: list[list[float]]  # List of [lat, lon] points following actual roads
    segments: list[RouteSegment] = Field(default_factory=list)
    steps: list[NavigationStep] = Field(default_factory=list)
    hazard_coverage_validated: bool = True
    hazard_coverage_notes: str | None = None


class EvacuationRouteResponse(BaseModel):
    """API response for POST /route/evacuate."""

    status: str
    message: str | None = None
    routing_provider: str = "OpenStreetMap Road Network (OSRM Engine)"
    route_verification_status: str = "verified_road_network"
    primary_route: EvacuationRoute | None = None
    alternative_routes: list[EvacuationRoute] = Field(default_factory=list)


# ============================================================
# HOMESTAY / ACCOMMODATION RECOMMENDATION
# ============================================================

class HomestayRequest(BaseModel):
    """Input payload for safe homestay and accommodation recommendation."""

    user_latitude: float = Field(..., description="User origin latitude in decimal degrees")
    user_longitude: float = Field(..., description="User origin longitude in decimal degrees")
    destination_latitude: float | None = Field(None, description="Optional target destination latitude")
    destination_longitude: float | None = Field(None, description="Optional target destination longitude")
    max_distance_km: float = Field(50.0, ge=1.0, le=300.0, description="Maximum geographic search radius in km")
    emergency_shelters_only: bool = Field(False, description="Filter for designated emergency shelters only")
    top_n: int = Field(5, ge=1, le=20, description="Maximum number of recommendations to return")

    w_location_safety: float = Field(0.40, ge=0.0, le=1.0, description="Weight for facility location hazard safety")
    w_route_safety: float = Field(0.40, ge=0.0, le=1.0, description="Weight for evacuation route safety score")
    w_proximity: float = Field(0.20, ge=0.0, le=1.0, description="Weight for spatial proximity")

    model_config = {
        "json_schema_extra": {
            "example": {
                "user_latitude": 30.3165,
                "user_longitude": 78.0322,
                "destination_latitude": None,
                "destination_longitude": None,
                "max_distance_km": 50.0,
                "emergency_shelters_only": False,
                "top_n": 5,
                "w_location_safety": 0.40,
                "w_route_safety": 0.40,
                "w_proximity": 0.20,
            }
        }
    }


class HomestayRecommendation(BaseModel):
    """Single accommodation recommendation with hazard, route, and scoring details."""

    osm_id: str
    name: str | None = None
    facility_type: str
    is_emergency_shelter: bool
    latitude: float
    longitude: float
    distance_from_user_km: float
    contact_phone: str | None = None
    osm_tags: dict[str, Any] = Field(default_factory=dict)

    # Location Hazard Assessment
    wildfire_risk: float | None = None
    landslide_risk: float | None = None
    combined_risk: float | None = None
    risk_level: str

    # Route Evacuation Metrics
    route_distance_km: float | None = None
    route_hazard_risk: float | None = None
    route_status: str

    # Multi-Criteria Recommendation Score (0 to 100)
    recommendation_score: float
    explanation: str

    # Explicitly Unavailable Commercial Fields (set to None; NOT fabricated)
    price_per_night_inr: None = None
    rating: None = None
    capacity_beds: int | None = None
    realtime_availability: None = None


class HomestayResponse(BaseModel):
    """API response for POST /recommend/homestays."""

    status: str
    total_found: int
    recommendations: list[HomestayRecommendation] = Field(default_factory=list)


# ============================================================
# AUTHENTICATION, USER PROFILE & RBAC
# ============================================================

class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=200)
    password: str = Field(..., min_length=6, max_length=128)
    phone: str | None = Field(None, max_length=30)
    state: str | None = Field(None, max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=200)
    password: str = Field(..., min_length=1, max_length=128)


class UserProfileOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: Literal["USER", "ADMIN"]
    is_active: bool
    phone: str | None = None
    state: str | None = None
    created_at: str
    updated_at: str
    last_login_at: str | None = None


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileOut


class UpdateProfileRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str | None = Field(None, max_length=30)
    state: str | None = Field(None, max_length=80)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6, max_length=128)


class UpdateUserStatusRequest(BaseModel):
    is_active: bool


class UpdateUserRoleRequest(BaseModel):
    role: Literal["USER", "ADMIN"]


# ============================================================
# SAFE ZONES & ADMIN SETTINGS
# ============================================================

class SafeZoneCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    facility_type: str = Field(..., min_length=2, max_length=80)
    state: str = Field(..., min_length=2, max_length=80)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    contact_phone: str | None = Field(None, max_length=40)
    capacity: int | None = Field(None, ge=0)
    notes: str | None = Field(None, max_length=500)
    is_active: bool = True


class SafeZoneUpdate(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=160)
    facility_type: str | None = Field(None, min_length=2, max_length=80)
    state: str | None = Field(None, min_length=2, max_length=80)
    latitude: float | None = Field(None, ge=-90.0, le=90.0)
    longitude: float | None = Field(None, ge=-180.0, le=180.0)
    contact_phone: str | None = Field(None, max_length=40)
    capacity: int | None = Field(None, ge=0)
    notes: str | None = Field(None, max_length=500)
    is_active: bool | None = None


class SystemSettingsUpdateRequest(BaseModel):
    default_max_risk_threshold: float = Field(..., ge=0.0, le=1.0)
    default_route_gamma: float = Field(..., ge=0.0, le=20.0)
    allow_user_registration: bool
    maintenance_notice: str = Field("", max_length=500)


# ============================================================
# SOS EMERGENCY ASSISTANCE & NOTIFICATIONS
# ============================================================

SOSEmergencyType = Literal[
    "Landslide",
    "Wildfire",
    "Flood",
    "Medical Emergency",
    "Accident",
    "Trapped / Missing Person",
    "Other",
]

SOSResponseStatus = Literal[
    "Pending",
    "Acknowledged",
    "Responding",
    "Resolved",
    "Cancelled",
]


class SOSCreateRequest(BaseModel):
    client_message_id: str | None = Field(None, min_length=4, max_length=120)
    emergency_type: SOSEmergencyType
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    location_description: str | None = Field(None, max_length=300)
    affected_people: int = Field(1, ge=1, le=500)
    message: str = Field(..., min_length=3, max_length=1000)
    contact_info: str | None = Field(None, max_length=120)
    client_created_at: str | None = Field(None, max_length=64)


class SOSStatusUpdateRequest(BaseModel):
    status: Literal["Acknowledged", "Responding", "Resolved", "Cancelled"]
    assigned_responder: str | None = Field(None, max_length=120)
    admin_notes: str | None = Field(None, max_length=1000)


class SOSStatusHistoryItem(BaseModel):
    id: int
    previous_status: str | None = None
    new_status: str
    changed_by_email: str | None = None
    note: str | None = None
    created_at: str


class SOSRecordResponse(BaseModel):
    id: int
    sos_id: str
    client_message_id: str | None = None
    user_id: int | None = None
    user_name: str | None = None
    user_email: str | None = None
    emergency_type: str
    latitude: float
    longitude: float
    location_description: str | None = None
    affected_people: int
    message: str
    contact_info: str | None = None
    delivery_status: str
    response_status: str
    assigned_responder: str | None = None
    admin_notes: str | None = None
    client_created_at: str | None = None
    created_at: str
    updated_at: str
    idempotent_replay: bool = False
    status_history: list[SOSStatusHistoryItem] = Field(default_factory=list)



