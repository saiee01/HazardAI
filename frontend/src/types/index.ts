// API types matching backend Pydantic schemas exactly

export interface HealthResponse {
  status: string;
  wildfire_model_loaded: boolean;
  landslide_model_loaded: boolean;
  wildfire_model_type: string;
  landslide_model_type: string;
  national_models_loaded?: boolean;
  supported_regions_count?: number;
}

export interface RegionSummary {
  state_id: string;
  state_name: string;
  type: string;
  centroid_lat: number;
  centroid_lon: number;
  min_lat: number;
  max_lat: number;
  min_lon: number;
  max_lon: number;
  validation_status: string;
  supported_hazards: string[];
}

export interface RegionsResponse {
  total_states: number;
  regions: RegionSummary[];
}

export interface WildfireInput {
  latitude: number;
  longitude: number;
  rainfall: number;
  elevation: number;
  slope: number;
  aspect: number;
  temperature: number;
  humidity: number;
  wind_speed: number;
  wind_direction: number;
}

export interface WildfirePrediction {
  fire_probability: number;
  risk_level: RiskLevel;
  model_version?: string;
  geographical_scope?: string;
  within_validated_domain?: boolean;
  state_name?: string | null;
  warning?: string | null;
}

export interface LandslideInput {
  latitude: number;
  longitude: number;
  rainfall: number;
  elevation: number;
  slope: number;
  aspect: number;
}

export interface LandslidePrediction {
  landslide_probability: number;
  risk_level: RiskLevel;
  model_version?: string;
  geographical_scope?: string;
  within_validated_domain?: boolean;
  state_name?: string | null;
  warning?: string | null;
}

export interface EnvironmentalDataRequest {
  latitude: number;
  longitude: number;
  hazard_type: 'landslide' | 'wildfire' | 'all';
}

export interface EnvironmentalDataResponse {
  latitude: number;
  longitude: number;
  within_india: boolean;
  within_validated_model_domain: boolean;
  location_name: string | null;
  state_name: string | null;
  rainfall: number | null;
  elevation: number | null;
  slope: number | null;
  aspect: number | null;
  temperature: number | null;
  humidity: number | null;
  wind_speed: number | null;
  wind_direction: number | null;
  data_sources: Record<string, string>;
  field_sources: Record<string, string>;
  fetched_at: string;
  data_status: 'success' | 'partial' | 'error' | string;
  missing_fields: string[];
  warnings: string[];
  message: string | null;
}

export interface RouteRequest {
  start_latitude: number;
  start_longitude: number;
  end_latitude: number;
  end_longitude: number;
  avoid_high_risk: boolean;
  max_risk_threshold: number;
  include_alternative_routes: boolean;
  gamma: number;
}

export interface NavigationStep {
  step_number: number;
  instruction: string;
  road_name?: string | null;
  distance_km: number;
  duration_minutes?: number | null;
  maneuver_type?: string | null;
  maneuver_modifier?: string | null;
  location?: [number, number];
}

export interface RouteSegment {
  segment_id: string;
  u: string;
  v: string;
  name: string | null;
  highway: string;
  distance_km: number;
  estimated_time_minutes: number | null;
  maxspeed_kmh: number | null;
  wildfire_risk: number | null;
  landslide_risk: number | null;
  combined_risk: number | null;
  risk_level: RiskLevel;
  geometry: [number, number][];
}

export interface EvacuationRoute {
  route_id: string;
  route_name?: string | null;
  routing_provider?: string;
  total_distance_km: number;
  estimated_time_minutes: number | null;
  overall_hazard_risk: number;
  overall_risk_level: RiskLevel;
  has_hazard_warnings: boolean;
  path_coordinates: [number, number][];
  segments: RouteSegment[];
  steps?: NavigationStep[];
  hazard_coverage_validated?: boolean;
  hazard_coverage_notes?: string | null;
}

export interface EvacuationRouteResponse {
  status: string;
  message: string | null;
  routing_provider?: string;
  route_verification_status?: string;
  primary_route: EvacuationRoute | null;
  alternative_routes: EvacuationRoute[];
}

export interface HomestayRequest {
  user_latitude: number;
  user_longitude: number;
  destination_latitude?: number | null;
  destination_longitude?: number | null;
  max_distance_km: number;
  emergency_shelters_only: boolean;
  top_n: number;
  w_location_safety: number;
  w_route_safety: number;
  w_proximity: number;
}

export interface HomestayRecommendation {
  osm_id: string;
  name: string | null;
  facility_type: string;
  is_emergency_shelter: boolean;
  latitude: number;
  longitude: number;
  distance_from_user_km: number;
  contact_phone: string | null;
  osm_tags: Record<string, string>;
  wildfire_risk: number | null;
  landslide_risk: number | null;
  combined_risk: number | null;
  risk_level: RiskLevel;
  route_distance_km: number | null;
  route_hazard_risk: number | null;
  route_status: string;
  recommendation_score: number;
  explanation: string;
  price_per_night_inr: null;
  rating: null;
  capacity_beds: number | null;
  realtime_availability: null;
}

export interface HomestayResponse {
  status: string;
  total_found: number;
  recommendations: HomestayRecommendation[];
}

export type RiskLevel = 'Low' | 'Moderate' | 'High' | 'Very High' | string;

// Application-level types
export interface PredictionHistoryEntry {
  id: string;
  type: 'wildfire' | 'landslide';
  timestamp: string;
  input: WildfireInput | LandslideInput;
  result: WildfirePrediction | LandslidePrediction;
  latitude: number;
  longitude: number;
}

export interface MapLocation {
  lat: number;
  lng: number;
}

// ─── Auth & RBAC Types ───────────────────────────────────────────────────────
export type UserRole = 'USER' | 'ADMIN';

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  phone?: string | null;
  state?: string | null;
  created_at: string;
  updated_at: string;
  last_login_at?: string | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface StoredPredictionItem {
  id: number;
  user_id?: number | null;
  user_email?: string;
  user_name?: string;
  hazard_type: 'wildfire' | 'landslide';
  latitude: number;
  longitude: number;
  location_name?: string | null;
  probability: number;
  risk_level: RiskLevel;
  input_params: Record<string, number>;
  within_validated_domain: boolean;
  created_at: string;
}

export interface StoredRouteItem {
  id: number;
  user_id?: number | null;
  user_email?: string;
  user_name?: string;
  start_latitude: number;
  start_longitude: number;
  end_latitude: number;
  end_longitude: number;
  origin_label?: string | null;
  destination_label?: string | null;
  route_name?: string | null;
  distance_km?: number | null;
  duration_minutes?: number | null;
  overall_hazard_risk?: number | null;
  overall_risk_level?: string | null;
  routing_provider?: string | null;
  alternatives_count: number;
  status: string;
  created_at: string;
}

export interface SafeZoneItem {
  id: number;
  name: string;
  facility_type: string;
  state: string;
  latitude: number;
  longitude: number;
  contact_phone?: string | null;
  capacity?: number | null;
  notes?: string | null;
  is_active: boolean | number;
  created_at: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: number;
  actor_user_id?: number | null;
  actor_email?: string | null;
  action: string;
  target_type?: string | null;
  target_id?: string | null;
  details?: Record<string, unknown> | null;
  created_at: string;
}

export interface SystemSettingsData {
  default_max_risk_threshold: number;
  default_route_gamma: number;
  allow_user_registration: boolean;
  maintenance_notice: string;
}

// ─── SOS Emergency Assistance & Notifications ─────────────────────────────────

export type SOSEmergencyType =
  | 'Landslide'
  | 'Wildfire'
  | 'Flood'
  | 'Medical Emergency'
  | 'Accident'
  | 'Trapped / Missing Person'
  | 'Other';

export type SOSResponseStatus =
  | 'Pending'
  | 'Acknowledged'
  | 'Responding'
  | 'Resolved'
  | 'Cancelled';

export type SOSOfflineStatus =
  | 'Draft'
  | 'Waiting for Internet'
  | 'Submitted to Server'
  | 'Acknowledged by Admin'
  | 'Responding'
  | 'Resolved'
  | 'Cancelled';

export interface SOSStatusHistoryItem {
  id: number;
  previous_status?: string | null;
  new_status: string;
  changed_by_email?: string | null;
  note?: string | null;
  created_at: string;
}

export interface SOSRecord {
  id: number;
  sos_id: string;
  client_message_id?: string | null;
  user_id?: number | null;
  user_name?: string | null;
  user_email?: string | null;
  emergency_type: SOSEmergencyType;
  latitude: number;
  longitude: number;
  location_description?: string | null;
  affected_people: number;
  message: string;
  contact_info?: string | null;
  delivery_status: string;
  response_status: SOSResponseStatus;
  assigned_responder?: string | null;
  admin_notes?: string | null;
  client_created_at?: string | null;
  created_at: string;
  updated_at: string;
  idempotent_replay?: boolean;
  status_history?: SOSStatusHistoryItem[];
}

export interface SOSCreatePayload {
  client_message_id?: string;
  emergency_type: SOSEmergencyType;
  latitude: number;
  longitude: number;
  location_description?: string;
  affected_people: number;
  message: string;
  contact_info?: string;
  client_created_at?: string;
}

export interface SOSOfflineDraft {
  client_message_id: string;
  payload: SOSCreatePayload;
  local_status: 'Draft' | 'Waiting for Internet';
  created_at: string;
  last_attempt_at?: string;
  last_error?: string;
}

export interface SOSStatistics {
  total: number;
  pending: number;
  acknowledged: number;
  responding: number;
  resolved: number;
  cancelled: number;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  notification_type: string;
  related_sos_id?: string | null;
  is_read: boolean;
  created_at: string;
}

