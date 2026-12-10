import { useState, useRef } from 'react';
import {
  AlertTriangle,
  Phone,
  MapPin,
  Shield,
  Building,
  ExternalLink,
  Info,
  LocateFixed,
  Search,
  Globe,
  CheckCircle2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import PageHeader from '../common/PageHeader';
import { LoadingSpinner } from '../common/Feedback';
import { api } from '../../services/api';
import {
  INDIA_STATES_EMERGENCY,
  matchIndianState,
  type IndianStateEmergencyProfile,
} from '../../data/indiaEmergency';

interface GeocodeSuggestion {
  place_id: string;
  display_name: string;
  lat: number;
  lon: number;
  state?: string | null;
  locality?: string | null;
}

const SAFETY_TIPS = {
  landslide: [
    'Avoid cutting slopes or excavating hillside foundations during monsoon and heavy rainfall periods.',
    'Constantly check for sudden ground fissures, tilted utility poles, or muddy spring discharge.',
    'Evacuate immediately upon persistent slope rumbling or localized rockfall.',
    'Never cross recently inundated bridges, culverts, or active debris flow channels.',
    'Maintain a 72-hour emergency grab kit containing drinking water, torch, medicines, and dry rations.',
  ],
  wildfire: [
    'Maintain a 30-meter defensible space free of dry leaf litter, brush, and flammable debris around structures.',
    'Keep vehicle fuel tanks topped up and parked facing outward for rapid evacuation.',
    'In heavy smoke conditions, cover mouth/nose with a damp cloth and keep headlights on low beam.',
    'Strictly avoid open burning or agricultural clearing under dry, high-wind conditions.',
    'Immediately dial 112 / 101 / 1070 upon sighting unattended smoke columns or forest fires.',
  ],
};

export default function EmergencyInfo() {
  const [selectedState, setSelectedState] = useState<IndianStateEmergencyProfile>(
    INDIA_STATES_EMERGENCY[0],
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [focused, setFocused] = useState(false);

  const [locating, setLocating] = useState(false);
  const [liveLocationInfo, setLiveLocationInfo] = useState<{
    label: string;
    lat: number;
    lon: number;
  } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setLocationError(null);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    // Immediately match state name if user typed a state
    const directState = matchIndianState(value);
    if (directState && value.trim().length >= 3 && directState.name.toLowerCase() === value.trim().toLowerCase()) {
      setSelectedState(directState);
    }

    if (value.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.geocode(value, 6);
        setSuggestions(res?.results || []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);
  };

  const stateMatches = searchQuery.trim()
    ? INDIA_STATES_EMERGENCY.filter(
        s =>
          s.id !== 'all_india' &&
          (s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            s.sdmaShort.toLowerCase().includes(searchQuery.toLowerCase())),
      ).slice(0, 4)
    : [];

  const handlePickState = (st: IndianStateEmergencyProfile) => {
    setSelectedState(st);
    setSearchQuery(st.name);
    setSuggestions([]);
    setFocused(false);
    setLiveLocationInfo(null);
    setLocationError(null);
  };

  const handlePickPlace = (place: GeocodeSuggestion) => {
    const matched = matchIndianState(place.state || place.display_name);
    if (matched) {
      setSelectedState(matched);
    }
    setSearchQuery(place.display_name.split(',').slice(0, 2).join(', '));
    setLiveLocationInfo({
      label: place.display_name.split(',').slice(0, 3).join(', '),
      lat: place.lat,
      lon: place.lon,
    });
    setSuggestions([]);
    setFocused(false);
    setLocationError(null);
  };

  const handleDetectLiveLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser. Please select your State/UT manually.');
      return;
    }

    setLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      async position => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        try {
          const res = await api.reverseGeocode(lat, lon);
          const first = res?.results?.[0];
          const detectedStateName: string | undefined = first?.state;
          const locality: string | undefined = first?.locality;
          const matched = matchIndianState(detectedStateName || first?.display_name);

          if (matched) {
            setSelectedState(matched);
            setSearchQuery(matched.name);
            setLiveLocationInfo({
              label: [locality, matched.name].filter(Boolean).join(', '),
              lat,
              lon,
            });
          } else {
            setSelectedState(INDIA_STATES_EMERGENCY[0]);
            setLiveLocationInfo({
              label: first?.display_name || `${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E`,
              lat,
              lon,
            });
            setLocationError(
              'Detected location is outside recognized Indian State/UT boundaries; showing pan-India national helplines.',
            );
          }
        } catch {
          setLocationError('Could not resolve your GPS coordinates to a state. Please select your State/UT manually.');
        } finally {
          setLocating(false);
        }
      },
      err => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError('Location permission denied. Allow location access or select your State/UT from the dropdown.');
        } else {
          setLocationError(`Unable to retrieve live GPS location (${err.message}). Select your State/UT manually.`);
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const isNational = selectedState.id === 'all_india';
  const regionLabel = isNational ? 'India (National)' : selectedState.name;

  const emergencyContacts = [
    {
      name: 'National Emergency Response System (ERSS)',
      number: '112',
      desc: 'Integrated pan-India emergency helpline (Police, Fire, Medical & Disaster)',
    },
    {
      name: isNational
        ? 'State Emergency Operations Centre (SEOC)'
        : `${selectedState.name} State EOC (${selectedState.sdmaShort})`,
      number: '1070',
      desc: isNational
        ? 'Toll-free State Disaster Management Operations Centre across Indian states'
        : `Toll-free state disaster helpline for ${selectedState.name}`,
    },
    {
      name: isNational
        ? 'District Emergency Operations Centre (DEOC)'
        : `${selectedState.name} District EOC (DDMA)`,
      number: '1077',
      desc: 'Toll-free District Collectorate / DDMA disaster control room',
    },
    {
      name: `${regionLabel} Police Control Room`,
      number: '100',
      desc: 'Direct state/UT police emergency dispatch (or dial 112)',
    },
    {
      name: 'Fire & Rescue Service',
      number: '101',
      desc: 'Immediate fire brigade & structural rescue response across India',
    },
    {
      name: 'Emergency Medical / Ambulance (EMRI)',
      number: '108',
      desc: 'Pan-India emergency ambulance and first-responder medical service',
    },
    {
      name: 'NDMA National Helpline',
      number: '1078',
      desc: 'National Disaster Management Authority helpline & public advisories',
    },
    {
      name: 'NDRF HQ Control Room',
      number: '011-24363260',
      desc: 'National Disaster Response Force Headquarters (New Delhi)',
    },
    {
      name: 'National Highway Accident Helpline',
      number: '1033',
      desc: '24×7 NHAI highway emergency & road clearance assistance',
    },
  ];

  const quickDial = [
    { number: '112', label: 'Pan-India Emergency (ERSS)' },
    { number: '1070', label: isNational ? 'State Disaster EOC' : `${selectedState.name} SEOC` },
    { number: '1077', label: 'District Disaster EOC' },
    { number: '108', label: 'Emergency Ambulance' },
  ];

  const authorities = [
    ...(isNational
      ? []
      : [
          {
            name: `${selectedState.sdmaName} (${selectedState.sdmaShort})`,
            url: selectedState.sdmaUrl,
            desc: `Official state disaster management portal for ${selectedState.name}`,
            icon: <Shield size={18} className="text-emerald-400" />,
          },
        ]),
    {
      name: 'National Disaster Management Authority (NDMA)',
      url: 'https://ndma.gov.in',
      desc: 'Government of India apex body for national disaster preparedness and response',
      icon: <Building size={18} className="text-purple-400" />,
    },
    {
      name: 'National Disaster Response Force (NDRF)',
      url: 'https://ndrf.gov.in',
      desc: 'Specialized pan-India disaster rescue battalions across all states & UTs',
      icon: <Shield size={18} className="text-blue-400" />,
    },
    {
      name: 'India Meteorological Department (IMD)',
      url: 'https://mausam.imd.gov.in',
      desc: 'All-India weather warnings, heavy rainfall alerts, and cyclone bulletins',
      icon: <AlertTriangle size={18} className="text-yellow-400" />,
    },
  ];

  const showDropdown = focused && (stateMatches.length > 0 || suggestions.length > 0 || searching);

  return (
    <div className="space-y-6">
      <PageHeader
        title="India-Wide Emergency Information & Response"
        subtitle="Pan-India & State/UT disaster hotlines, live location detection, and safety protocols across all 28 States & 8 UTs"
        icon={<AlertTriangle size={22} className="text-red-400" />}
      />

      {/* State / UT Selector + Live Location Bar */}
      <div className="card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Search city or state */}
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => handleSearchChange(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 200)}
              placeholder="Enter any Indian State, UT, or City (e.g. Maharashtra, Pune, Assam, Kerala)…"
              className="input-field text-xs pl-9 pr-7 w-full"
            />
            {searchQuery && (
              <button
                type="button"
                onMouseDown={e => {
                  e.preventDefault();
                  setSearchQuery('');
                  setSuggestions([]);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <X size={12} />
              </button>
            )}
            {showDropdown && (
              <div className="absolute z-[2000] top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-64 overflow-y-auto">
                {stateMatches.map(st => (
                  <button
                    key={st.id}
                    type="button"
                    onMouseDown={() => handlePickState(st)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-slate-800 text-emerald-300 flex items-center justify-between gap-2 border-b border-slate-800"
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <Globe size={12} />
                      {st.name}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{st.sdmaShort} · {st.type}</span>
                  </button>
                ))}
                {searching && (
                  <div className="px-3 py-2 text-xs text-slate-400 flex items-center gap-2">
                    <LoadingSpinner size="sm" /> Searching Indian locations…
                  </div>
                )}
                {suggestions.map(item => (
                  <button
                    key={`${item.place_id}-${item.lat}`}
                    type="button"
                    onMouseDown={() => handlePickPlace(item)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-slate-800 text-slate-200 flex items-start gap-2 border-b border-slate-800 last:border-0"
                  >
                    <MapPin size={12} className="flex-shrink-0 mt-0.5 text-blue-400" />
                    <span className="truncate">{item.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Direct Dropdown of all 28 States + 8 UTs */}
          <select
            value={selectedState.id}
            onChange={e => {
              const found = INDIA_STATES_EMERGENCY.find(s => s.id === e.target.value);
              if (found) {
                setSelectedState(found);
                setSearchQuery(found.id === 'all_india' ? '' : found.name);
                setLiveLocationInfo(null);
                setLocationError(null);
              }
            }}
            className="input-field text-xs lg:w-64"
          >
            {INDIA_STATES_EMERGENCY.map(st => (
              <option key={st.id} value={st.id}>
                {st.name} {st.type !== 'National' ? `(${st.sdmaShort})` : ''}
              </option>
            ))}
          </select>

          {/* Live GPS Location Button */}
          <button
            type="button"
            onClick={handleDetectLiveLocation}
            disabled={locating}
            className="btn-primary text-xs flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {locating ? <LoadingSpinner size="sm" /> : <LocateFixed size={14} />}
            {locating ? 'Detecting Location…' : 'Use My Live Location'}
          </button>
        </div>

        {/* Live Location Detection Badge */}
        {liveLocationInfo && (
          <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-300">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={14} />
              <span>
                Detected Location: <strong>{liveLocationInfo.label}</strong> → Showing{' '}
                <strong>{selectedState.name}</strong> emergency directory
              </span>
            </span>
            <span className="font-mono text-[11px] text-emerald-400/80">
              {liveLocationInfo.lat.toFixed(5)}°N, {liveLocationInfo.lon.toFixed(5)}°E
            </span>
          </div>
        )}

        {locationError && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-xs text-amber-300">
            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
            <span>{locationError}</span>
          </div>
        )}
      </div>

      {/* Response Notice */}
      <div className="card p-4 border border-blue-500/20 bg-blue-500/5 flex items-start gap-3">
        <Info size={16} className="text-blue-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-blue-300 mb-1">
            Official Response Directory — {selectedState.name}
          </p>
          <p className="text-xs text-blue-200/80 leading-relaxed">
            Showing verified pan-India &amp; state-level emergency helplines for{' '}
            <strong className="text-white">{selectedState.name}</strong> ({selectedState.sdmaName}).{' '}
            Key regional hazard profile: {selectedState.hazardFocus}. For immediate life-safety
            emergencies anywhere in India, dial <strong className="text-white underline">112</strong>,{' '}
            <strong className="text-white underline">1070</strong> (State EOC), or{' '}
            <strong className="text-white underline">1077</strong> (District EOC).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-4">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <Phone size={15} className="text-red-400" />
              Verified Emergency Hotlines ({regionLabel})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {emergencyContacts.map(c => (
                <div
                  key={c.name}
                  className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-700/50 hover:border-slate-600 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-200">{c.name}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{c.desc}</p>
                    </div>
                    <a
                      href={`tel:${c.number}`}
                      className="flex-shrink-0 font-bold text-base text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      {c.number}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                <Shield size={15} className="text-blue-400" />
                Landslide Safety Protocols
              </h3>
              <ul className="space-y-2.5">
                {SAFETY_TIPS.landslide.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-slate-400">
                    <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center flex-shrink-0 text-[10px] font-bold mt-0.5">
                      {i + 1}
                    </span>
                    <span className="leading-relaxed">{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
                <Shield size={15} className="text-orange-400" />
                Wildfire Safety Protocols
              </h3>
              <ul className="space-y-2.5">
                {SAFETY_TIPS.wildfire.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-slate-400">
                    <span className="w-4 h-4 rounded-full bg-orange-500/20 text-orange-400 flex items-center justify-center flex-shrink-0 text-[10px] font-bold mt-0.5">
                      {i + 1}
                    </span>
                    <span className="leading-relaxed">{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5 border border-red-500/30 bg-red-500/10">
            <h3 className="text-sm font-semibold text-red-300 mb-3 flex items-center gap-2">
              <Phone size={15} />
              Quick Emergency Dial
            </h3>
            <div className="space-y-2">
              {quickDial.map(c => (
                <a
                  key={c.number}
                  href={`tel:${c.number}`}
                  className="flex items-center justify-between p-3 rounded-xl bg-red-950/60 border border-red-500/30 hover:bg-red-900/60 transition-colors"
                >
                  <span className="text-xs text-slate-200">{c.label}</span>
                  <span className="text-lg font-bold text-red-400">{c.number}</span>
                </a>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <Building size={15} className="text-blue-400" />
              Disaster Management Authorities
            </h3>
            <div className="space-y-3">
              {authorities.map(auth => (
                <a
                  key={auth.name}
                  href={auth.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-700/50 hover:border-blue-500/40 transition-colors group"
                >
                  <div className="flex-shrink-0 mt-0.5">{auth.icon}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-200 group-hover:text-blue-400 transition-colors">
                      {auth.name}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{auth.desc}</p>
                  </div>
                  <ExternalLink
                    size={12}
                    className="flex-shrink-0 text-slate-500 group-hover:text-blue-400 transition-colors"
                  />
                </a>
              ))}
            </div>
          </div>

          <Link
            to="/evacuation"
            className="block card p-4 border border-blue-500/20 bg-blue-500/5 hover:border-blue-500/40 transition-colors"
          >
            <div className="flex items-start gap-2">
              <MapPin size={14} className="text-blue-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-blue-300 mb-1">
                  India-Wide Evacuation &amp; Shelter Routing →
                </p>
                <p className="text-[10px] text-blue-200/70 leading-relaxed">
                  Open the Evacuation Planner to compute live road routes and safe accommodations anywhere in India.
                </p>
              </div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
