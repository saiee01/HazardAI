import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { INDIA_BOUNDS } from '../../utils';

interface PredictionMapProps {
  lat: number;
  lng: number;
  onLocationSelect: (lat: number, lng: number) => void;
  height?: string;
  markerColor?: 'blue' | 'orange';
  locationLabel?: string | null;
}

export default function PredictionMap({
  lat,
  lng,
  onLocationSelect,
  height = '340px',
  markerColor = 'blue',
  locationLabel,
}: PredictionMapProps) {
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const haloRef = useRef<L.CircleMarker | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onLocationSelect);
  onSelectRef.current = onLocationSelect;

  const color = markerColor === 'orange' ? '#f97316' : '#3b82f6';

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const validCenter: [number, number] =
      Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
        ? [lat, lng]
        : [INDIA_BOUNDS.centerLat, INDIA_BOUNDS.centerLng];

    const map = L.map(containerRef.current, {
      center: validCenter,
      zoom: 5,
      minZoom: 4,
      maxZoom: 18,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    haloRef.current = L.circleMarker(validCenter, {
      radius: 16,
      color,
      weight: 2,
      opacity: 0.7,
      fillColor: color,
      fillOpacity: 0.18,
    }).addTo(map);

    const icon = L.divIcon({
      html: `<div style="width:16px;height:16px;background:${color};border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.6)"></div>`,
      className: '',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });

    markerRef.current = L.marker(validCenter, { icon, draggable: true }).addTo(map);

    markerRef.current.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      haloRef.current?.setLatLng([pos.lat, pos.lng]);
      onSelectRef.current(pos.lat, pos.lng);
    });

    map.on('click', (e) => {
      const { lat: clickLat, lng: clickLng } = e.latlng;
      markerRef.current?.setLatLng([clickLat, clickLng]);
      haloRef.current?.setLatLng([clickLat, clickLng]);
      onSelectRef.current(clickLat, clickLng);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      haloRef.current = null;
    };
  }, [color]);

  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      if (locationLabel) {
        markerRef.current.bindPopup(
          `<div style="font-size:12px;color:#0f172a"><strong>${locationLabel}</strong><br/>${lat.toFixed(6)}°N, ${lng.toFixed(6)}°E</div>`
        );
      }
    }
    if (haloRef.current) {
      haloRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng, locationLabel]);

  return <div ref={containerRef} style={{ height, width: '100%' }} className="rounded-lg overflow-hidden" />;
}
