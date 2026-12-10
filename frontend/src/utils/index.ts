import type { RiskLevel } from '../types';

export function getRiskColor(level: RiskLevel): string {
  switch (level) {
    case 'Low': return '#10b981';        // emerald-500
    case 'Moderate': return '#f59e0b';   // amber-500
    case 'High': return '#f97316';       // orange-500
    case 'Very High': return '#ef4444';  // red-500
    default: return '#6b7280';
  }
}

export function getRiskBgClass(level: RiskLevel): string {
  switch (level) {
    case 'Low': return 'risk-low';
    case 'Moderate': return 'risk-moderate';
    case 'High': return 'risk-high';
    case 'Very High': return 'risk-very-high';
    default: return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
  }
}

export function getRiskTextClass(level: RiskLevel): string {
  switch (level) {
    case 'Low': return 'text-emerald-400';
    case 'Moderate': return 'text-yellow-400';
    case 'High': return 'text-orange-400';
    case 'Very High': return 'text-red-400';
    default: return 'text-slate-400';
  }
}

export function probabilityToPercent(p: number): string {
  return (p * 100).toFixed(1) + '%';
}

export function formatDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

// India-wide map bounds (default view)
export const INDIA_BOUNDS = {
  north: 35.70,
  south: 6.75,
  east: 97.40,
  west: 68.10,
  centerLat: 20.5937,
  centerLng: 78.9629,
};

// Kept for backward compatibility with prediction components
export const UTTARAKHAND_BOUNDS = {
  north: 31.45,
  south: 28.72,
  east: 81.05,
  west: 77.57,
  centerLat: 30.0668,
  centerLng: 79.0193,
};

export function isInIndia(lat: number, lng: number): boolean {
  return (
    lat >= INDIA_BOUNDS.south &&
    lat <= INDIA_BOUNDS.north &&
    lng >= INDIA_BOUNDS.west &&
    lng <= INDIA_BOUNDS.east
  );
}

/** @deprecated Use INDIA_LOCATIONS instead */
export const UTTARAKHAND_DISTRICTS = [
  { name: 'Dehradun', lat: 30.3165, lng: 78.0322 },
  { name: 'Haridwar', lat: 29.9457, lng: 78.1642 },
  { name: 'Nainital', lat: 29.3919, lng: 79.4542 },
  { name: 'Almora', lat: 29.5979, lng: 79.6499 },
  { name: 'Pithoragarh', lat: 29.5833, lng: 80.2167 },
  { name: 'Chamoli', lat: 30.3983, lng: 79.3195 },
  { name: 'Rudraprayag', lat: 30.2831, lng: 78.9811 },
  { name: 'Tehri Garhwal', lat: 30.3686, lng: 78.4322 },
  { name: 'Uttarkashi', lat: 30.7268, lng: 78.4354 },
  { name: 'Pauri Garhwal', lat: 30.1495, lng: 78.7797 },
  { name: 'Bageshwar', lat: 29.8360, lng: 79.7703 },
  { name: 'Champawat', lat: 29.3338, lng: 80.0917 },
  { name: 'Udham Singh Nagar', lat: 29.0014, lng: 79.5225 },
];

// India-wide major cities & locations for quick selection
export const INDIA_LOCATIONS = [
  // Uttarakhand (prediction coverage available)
  { name: 'Dehradun, Uttarakhand', lat: 30.3165, lng: 78.0322, state: 'Uttarakhand' },
  { name: 'Haridwar, Uttarakhand', lat: 29.9457, lng: 78.1642, state: 'Uttarakhand' },
  { name: 'Nainital, Uttarakhand', lat: 29.3919, lng: 79.4542, state: 'Uttarakhand' },
  { name: 'Rishikesh, Uttarakhand', lat: 30.0869, lng: 78.2676, state: 'Uttarakhand' },
  { name: 'Mussoorie, Uttarakhand', lat: 30.4598, lng: 78.0644, state: 'Uttarakhand' },
  { name: 'Almora, Uttarakhand', lat: 29.5979, lng: 79.6499, state: 'Uttarakhand' },
  // Delhi & NCR
  { name: 'New Delhi, Delhi', lat: 28.6139, lng: 77.2090, state: 'Delhi' },
  { name: 'Gurgaon, Haryana', lat: 28.4595, lng: 77.0266, state: 'Haryana' },
  { name: 'Noida, Uttar Pradesh', lat: 28.5355, lng: 77.3910, state: 'Uttar Pradesh' },
  // Maharashtra
  { name: 'Mumbai, Maharashtra', lat: 19.0760, lng: 72.8777, state: 'Maharashtra' },
  { name: 'Pune, Maharashtra', lat: 18.5204, lng: 73.8567, state: 'Maharashtra' },
  { name: 'Nagpur, Maharashtra', lat: 21.1458, lng: 79.0882, state: 'Maharashtra' },
  // Rajasthan
  { name: 'Jaipur, Rajasthan', lat: 26.9124, lng: 75.7873, state: 'Rajasthan' },
  { name: 'Jodhpur, Rajasthan', lat: 26.2389, lng: 73.0243, state: 'Rajasthan' },
  { name: 'Udaipur, Rajasthan', lat: 24.5854, lng: 73.7125, state: 'Rajasthan' },
  // Karnataka
  { name: 'Bengaluru, Karnataka', lat: 12.9716, lng: 77.5946, state: 'Karnataka' },
  { name: 'Mysuru, Karnataka', lat: 12.2958, lng: 76.6394, state: 'Karnataka' },
  { name: 'Hubli, Karnataka', lat: 15.3647, lng: 75.1240, state: 'Karnataka' },
  // Tamil Nadu
  { name: 'Chennai, Tamil Nadu', lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu' },
  { name: 'Coimbatore, Tamil Nadu', lat: 11.0168, lng: 76.9558, state: 'Tamil Nadu' },
  { name: 'Madurai, Tamil Nadu', lat: 9.9252, lng: 78.1198, state: 'Tamil Nadu' },
  // West Bengal
  { name: 'Kolkata, West Bengal', lat: 22.5726, lng: 88.3639, state: 'West Bengal' },
  { name: 'Siliguri, West Bengal', lat: 26.7271, lng: 88.3953, state: 'West Bengal' },
  // Telangana & Andhra Pradesh
  { name: 'Hyderabad, Telangana', lat: 17.3850, lng: 78.4867, state: 'Telangana' },
  { name: 'Vijayawada, Andhra Pradesh', lat: 16.5062, lng: 80.6480, state: 'Andhra Pradesh' },
  { name: 'Visakhapatnam, Andhra Pradesh', lat: 17.6868, lng: 83.2185, state: 'Andhra Pradesh' },
  // Gujarat
  { name: 'Ahmedabad, Gujarat', lat: 23.0225, lng: 72.5714, state: 'Gujarat' },
  { name: 'Surat, Gujarat', lat: 21.1702, lng: 72.8311, state: 'Gujarat' },
  { name: 'Vadodara, Gujarat', lat: 22.3072, lng: 73.1812, state: 'Gujarat' },
  // Uttar Pradesh
  { name: 'Lucknow, Uttar Pradesh', lat: 26.8467, lng: 80.9462, state: 'Uttar Pradesh' },
  { name: 'Agra, Uttar Pradesh', lat: 27.1767, lng: 78.0081, state: 'Uttar Pradesh' },
  { name: 'Varanasi, Uttar Pradesh', lat: 25.3176, lng: 82.9739, state: 'Uttar Pradesh' },
  { name: 'Kanpur, Uttar Pradesh', lat: 26.4499, lng: 80.3319, state: 'Uttar Pradesh' },
  // Madhya Pradesh
  { name: 'Bhopal, Madhya Pradesh', lat: 23.2599, lng: 77.4126, state: 'Madhya Pradesh' },
  { name: 'Indore, Madhya Pradesh', lat: 22.7196, lng: 75.8577, state: 'Madhya Pradesh' },
  // Punjab & Haryana
  { name: 'Chandigarh', lat: 30.7333, lng: 76.7794, state: 'Chandigarh' },
  { name: 'Amritsar, Punjab', lat: 31.6340, lng: 74.8723, state: 'Punjab' },
  { name: 'Ludhiana, Punjab', lat: 30.9010, lng: 75.8573, state: 'Punjab' },
  // Himachal Pradesh
  { name: 'Shimla, Himachal Pradesh', lat: 31.1048, lng: 77.1734, state: 'Himachal Pradesh' },
  { name: 'Manali, Himachal Pradesh', lat: 32.2396, lng: 77.1887, state: 'Himachal Pradesh' },
  // Jammu & Kashmir
  { name: 'Srinagar, J&K', lat: 34.0837, lng: 74.7973, state: 'Jammu & Kashmir' },
  { name: 'Jammu, J&K', lat: 32.7266, lng: 74.8570, state: 'Jammu & Kashmir' },
  // Bihar & Jharkhand
  { name: 'Patna, Bihar', lat: 25.5941, lng: 85.1376, state: 'Bihar' },
  { name: 'Ranchi, Jharkhand', lat: 23.3441, lng: 85.3096, state: 'Jharkhand' },
  // Odisha
  { name: 'Bhubaneswar, Odisha', lat: 20.2961, lng: 85.8245, state: 'Odisha' },
  // Assam & Northeast
  { name: 'Guwahati, Assam', lat: 26.1445, lng: 91.7362, state: 'Assam' },
  { name: 'Imphal, Manipur', lat: 24.8170, lng: 93.9368, state: 'Manipur' },
  // Kerala
  { name: 'Thiruvananthapuram, Kerala', lat: 8.5241, lng: 76.9366, state: 'Kerala' },
  { name: 'Kochi, Kerala', lat: 9.9312, lng: 76.2673, state: 'Kerala' },
  { name: 'Kozhikode, Kerala', lat: 11.2588, lng: 75.7804, state: 'Kerala' },
  // Goa
  { name: 'Panaji, Goa', lat: 15.4909, lng: 73.8278, state: 'Goa' },
  // Chhattisgarh
  { name: 'Raipur, Chhattisgarh', lat: 21.2514, lng: 81.6296, state: 'Chhattisgarh' },
  // Kanyakumari (southernmost)
  { name: 'Kanyakumari, Tamil Nadu', lat: 8.0883, lng: 77.5385, state: 'Tamil Nadu' },
];

