import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LoginPage from './components/auth/LoginPage';
import AppLayout from './components/layout/AppLayout';

// Existing User Pages (reused without rebuilding)
import Dashboard from './components/dashboard/Dashboard';
import LandslidePrediction from './components/prediction/LandslidePrediction';
import WildfirePrediction from './components/prediction/WildfirePrediction';
import HazardMap from './components/maps/HazardMap';
import EvacuationPlanner from './components/evacuation/EvacuationPlanner';
import Analytics from './components/analytics/Analytics';
import EmergencyInfo from './components/emergency/EmergencyInfo';

// New User Pages
import MyPredictionHistory from './components/user/MyPredictionHistory';
import MyRouteHistory from './components/user/MyRouteHistory';
import ProfileSettings from './components/user/ProfileSettings';
import SOSEmergencyPage from './components/user/SOSEmergencyPage';
import MySOSHistory from './components/user/MySOSHistory';

// New Admin Pages
import AdminDashboard from './components/admin/AdminDashboard';
import AdminSOSMonitoring from './components/admin/AdminSOSMonitoring';
import UserManagement from './components/admin/UserManagement';
import AdminPredictionHistory from './components/admin/AdminPredictionHistory';
import AdminRouteHistory from './components/admin/AdminRouteHistory';
import HazardMonitoring from './components/admin/HazardMonitoring';
import ModelManagement from './components/admin/ModelManagement';
import SystemAnalytics from './components/admin/SystemAnalytics';
import SafeZoneManagement from './components/admin/SafeZoneManagement';
import AdminSystemSettings from './components/admin/AdminSystemSettings';
import AuditLogs from './components/admin/AuditLogs';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* USER PANEL ROUTES */}
          <Route element={<ProtectedRoute allowedRoles={['USER']} />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/landslide" element={<LandslidePrediction />} />
              <Route path="/wildfire" element={<WildfirePrediction />} />
              <Route path="/map" element={<HazardMap />} />
              <Route path="/evacuation" element={<EvacuationPlanner />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/emergency" element={<EmergencyInfo />} />
              <Route path="/sos" element={<SOSEmergencyPage />} />
              <Route path="/my-sos" element={<MySOSHistory />} />
              <Route path="/my-predictions" element={<MyPredictionHistory />} />
              <Route path="/my-routes" element={<MyRouteHistory />} />
              <Route path="/profile" element={<ProfileSettings />} />
            </Route>
          </Route>

          {/* ADMIN PANEL ROUTES */}
          <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
            <Route element={<AppLayout />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/sos" element={<AdminSOSMonitoring />} />
              <Route path="/admin/users" element={<UserManagement />} />
              <Route path="/admin/predictions" element={<AdminPredictionHistory />} />
              <Route path="/admin/routes" element={<AdminRouteHistory />} />
              <Route path="/admin/monitoring" element={<HazardMonitoring />} />
              <Route path="/admin/models" element={<ModelManagement />} />
              <Route path="/admin/analytics" element={<SystemAnalytics />} />
              <Route path="/admin/safe-zones" element={<SafeZoneManagement />} />
              <Route path="/admin/settings" element={<AdminSystemSettings />} />
              <Route path="/admin/audit-logs" element={<AuditLogs />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
