import axios, { AxiosError } from 'axios';
import type {
  HealthResponse,
  WildfireInput,
  WildfirePrediction,
  LandslideInput,
  LandslidePrediction,
  RouteRequest,
  EvacuationRouteResponse,
  HomestayRequest,
  HomestayResponse,
  EnvironmentalDataRequest,
  EnvironmentalDataResponse,
  AuthResponse,
  AuthUser,
  NotificationItem,
  SOSCreatePayload,
  SOSRecord,
  SOSStatistics,
  SystemSettingsData,
} from '../types';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';
export const AUTH_TOKEN_KEY = 'hazardai_auth_token';

const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Generic error handler
function handleApiError(error: unknown): never {
  if (error instanceof AxiosError) {
    if (error.code === 'ECONNREFUSED' || error.code === 'ERR_NETWORK') {
      throw new Error('Cannot connect to backend. Ensure the server is running at ' + BASE_URL);
    }
    if (error.code === 'ECONNABORTED') {
      throw new Error('Request timed out. The server may be overloaded.');
    }
    const detail = error.response?.data?.detail;
    if (detail) throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    throw new Error(`API error ${error.response?.status}: ${error.message}`);
  }
  throw error;
}

export const api = {
  async getHealth(): Promise<HealthResponse> {
    try {
      const { data } = await apiClient.get<HealthResponse>('/health');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getRegions(): Promise<import('../types').RegionsResponse> {
    try {
      const { data } = await apiClient.get<import('../types').RegionsResponse>('/regions');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async predictWildfire(input: WildfireInput): Promise<WildfirePrediction> {
    try {
      const { data } = await apiClient.post<WildfirePrediction>('/predict/wildfire', input);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async predictLandslide(input: LandslideInput): Promise<LandslidePrediction> {
    try {
      const { data } = await apiClient.post<LandslidePrediction>('/predict/landslide', input);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async fetchEnvironmentalData(
    request: EnvironmentalDataRequest,
    signal?: AbortSignal,
  ): Promise<EnvironmentalDataResponse> {
    try {
      const { data } = await apiClient.post<EnvironmentalDataResponse>('/environmental-data', request, {
        signal,
      });
      return data;
    } catch (err) {
      if (axios.isCancel(err)) {
        throw err;
      }
      return handleApiError(err);
    }
  },

  async planEvacuationRoute(request: RouteRequest): Promise<EvacuationRouteResponse> {
    try {
      const { data } = await apiClient.post<EvacuationRouteResponse>('/route', request);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async planSafeRoute(request: RouteRequest): Promise<EvacuationRouteResponse> {
    try {
      const { data } = await apiClient.post<EvacuationRouteResponse>('/route/safe', request);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async geocode(query: string, limit = 5): Promise<any> {
    try {
      const { data } = await apiClient.get('/geocode', { params: { q: query, limit } });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async reverseGeocode(lat: number, lon: number): Promise<any> {
    try {
      const { data } = await apiClient.get('/geocode', { params: { lat, lon } });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getCoverage(): Promise<any> {
    try {
      const { data } = await apiClient.get('/coverage');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async recommendHomestays(request: HomestayRequest): Promise<HomestayResponse> {
    try {
      const { data } = await apiClient.post<HomestayResponse>('/recommend/homestays', request);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  // ─── Auth & User Profile ─────────────────────────────────────────────────
  async login(email: string, password: string): Promise<AuthResponse> {
    try {
      const { data } = await apiClient.post<AuthResponse>('/auth/login', { email, password });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async register(payload: {
    full_name: string;
    email: string;
    password: string;
    phone?: string;
    state?: string;
  }): Promise<AuthResponse> {
    try {
      const { data } = await apiClient.post<AuthResponse>('/auth/register', payload);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Ignore network error on logout; local session will still clear
    }
  },

  async getMe(): Promise<AuthUser> {
    try {
      const { data } = await apiClient.get<AuthUser>('/auth/me');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async updateProfile(payload: { full_name: string; phone?: string; state?: string }): Promise<AuthUser> {
    try {
      const { data } = await apiClient.put<AuthUser>('/auth/profile', payload);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async changePassword(current_password: string, new_password: string): Promise<{ status: string; message: string }> {
    try {
      const { data } = await apiClient.post('/auth/change-password', { current_password, new_password });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getMyPredictions(params?: { hazard_type?: string; risk_level?: string }): Promise<any> {
    try {
      const { data } = await apiClient.get('/user/predictions', { params });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getMyRoutes(): Promise<any> {
    try {
      const { data } = await apiClient.get('/user/routes');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  // ─── Admin Endpoints ─────────────────────────────────────────────────────
  async getAdminDashboard(): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/dashboard');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminUsers(params?: { q?: string; role?: string; is_active?: boolean }): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/users', { params });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async updateAdminUserStatus(userId: number, is_active: boolean): Promise<any> {
    try {
      const { data } = await apiClient.patch(`/admin/users/${userId}/status`, { is_active });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async updateAdminUserRole(userId: number, role: 'USER' | 'ADMIN'): Promise<any> {
    try {
      const { data } = await apiClient.patch(`/admin/users/${userId}/role`, { role });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminPredictions(params?: { hazard_type?: string; risk_level?: string; q?: string }): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/predictions', { params });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminRoutes(params?: { q?: string }): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/routes', { params });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminMonitoring(): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/monitoring');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminModels(): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/models');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminAnalytics(days = 30): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/analytics', { params: { days } });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminSafeZones(): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/safe-zones');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async createAdminSafeZone(payload: Record<string, unknown>): Promise<any> {
    try {
      const { data } = await apiClient.post('/admin/safe-zones', payload);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async updateAdminSafeZone(zoneId: number, payload: Record<string, unknown>): Promise<any> {
    try {
      const { data } = await apiClient.put(`/admin/safe-zones/${zoneId}`, payload);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async deleteAdminSafeZone(zoneId: number): Promise<any> {
    try {
      const { data } = await apiClient.delete(`/admin/safe-zones/${zoneId}`);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminSettings(): Promise<{ status: string; settings: SystemSettingsData }> {
    try {
      const { data } = await apiClient.get('/admin/settings');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async updateAdminSettings(payload: SystemSettingsData): Promise<{ status: string; settings: SystemSettingsData }> {
    try {
      const { data } = await apiClient.put('/admin/settings', payload);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminAuditLogs(params?: { action?: string; q?: string }): Promise<any> {
    try {
      const { data } = await apiClient.get('/admin/audit-logs', { params });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  // ─── SOS Emergency & Notifications Endpoints ─────────────────────────────
  async createSOS(payload: SOSCreatePayload): Promise<SOSRecord> {
    try {
      const { data } = await apiClient.post<SOSRecord>('/sos/create', payload);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getMySOSRequests(): Promise<{ total: number; requests: SOSRecord[] }> {
    try {
      const { data } = await apiClient.get('/sos/my-requests');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getSOSDetail(sosId: string): Promise<SOSRecord> {
    try {
      const { data } = await apiClient.get<SOSRecord>(`/sos/${encodeURIComponent(sosId)}`);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async cancelMySOS(sosId: string): Promise<SOSRecord> {
    try {
      const { data } = await apiClient.post<SOSRecord>(`/sos/${encodeURIComponent(sosId)}/cancel`);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getNotifications(): Promise<{ unread_count: number; notifications: NotificationItem[] }> {
    try {
      const { data } = await apiClient.get('/notifications');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async markNotificationRead(notifId: number): Promise<void> {
    try {
      await apiClient.post(`/notifications/${notifId}/read`);
    } catch (err) {
      return handleApiError(err);
    }
  },

  async markAllNotificationsRead(): Promise<void> {
    try {
      await apiClient.post('/notifications/read-all');
    } catch (err) {
      return handleApiError(err);
    }
  },

  // ─── Admin SOS Monitoring Endpoints ──────────────────────────────────────
  async getAdminSOSList(params?: { status?: string; emergency_type?: string; q?: string }): Promise<{ total: number; requests: SOSRecord[] }> {
    try {
      const { data } = await apiClient.get('/admin/sos', { params });
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminSOSStatistics(): Promise<SOSStatistics> {
    try {
      const { data } = await apiClient.get<SOSStatistics>('/admin/sos/statistics');
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async getAdminSOSDetail(sosId: string): Promise<SOSRecord> {
    try {
      const { data } = await apiClient.get<SOSRecord>(`/admin/sos/${encodeURIComponent(sosId)}`);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },

  async updateAdminSOSStatus(
    sosId: string,
    payload: {
      status: 'Acknowledged' | 'Responding' | 'Resolved' | 'Cancelled';
      assigned_responder?: string;
      admin_notes?: string;
    }
  ): Promise<SOSRecord> {
    try {
      const { data } = await apiClient.patch<SOSRecord>(`/admin/sos/${encodeURIComponent(sosId)}/status`, payload);
      return data;
    } catch (err) {
      return handleApiError(err);
    }
  },
};

export { BASE_URL };

