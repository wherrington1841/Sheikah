import React, { useState, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';

// Self-contained dynamic Leaflet map component to prevent SSR/compilation issues in React 19
function LocationMap({ latitude, longitude, radiusMeters, onChangeCoords }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const [leafletLoaded, setLeafletLoaded] = useState(!!window.L);

  useEffect(() => {
    if (window.L) {
      setLeafletLoaded(true);
      return;
    }

    // Inject Leaflet CSS
    let link = document.getElementById('leaflet-css');
    if (!link) {
      link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    // Inject Leaflet JS
    let script = document.getElementById('leaflet-js');
    if (!script) {
      script = document.createElement('script');
      script.id = 'leaflet-js';
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      document.body.appendChild(script);
    }

    const handleScriptLoad = () => {
      setLeafletLoaded(true);
    };

    script.addEventListener('load', handleScriptLoad);
    return () => {
      script.removeEventListener('load', handleScriptLoad);
    };
  }, []);

  useEffect(() => {
    if (!leafletLoaded || !mapContainerRef.current) return;

    const L = window.L;
    if (!L) return;

    // Destroy existing instance to avoid duplicate containers
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(mapContainerRef.current).setView([latitude, longitude], 15);
    mapRef.current = map;

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
    }).addTo(map);

    // Create marker
    const marker = L.marker([latitude, longitude], { draggable: true }).addTo(map);
    markerRef.current = marker;

    // Create radius circle
    const initialRadius = typeof radiusMeters === 'number' && !isNaN(radiusMeters) && radiusMeters > 0 ? radiusMeters : 10;
    const circle = L.circle([latitude, longitude], {
      color: '#3b82f6',
      fillColor: '#3b82f6',
      fillOpacity: 0.15,
      radius: initialRadius
    }).addTo(map);
    circleRef.current = circle;

    // Fit map bounds to the circle area
    const bounds = circle.getBounds();
    map.fitBounds(bounds, { padding: [20, 20] });

    marker.on('drag', () => {
      const position = marker.getLatLng();
      if (circleRef.current) {
        circleRef.current.setLatLng(position);
      }
      if (onChangeCoords) {
        onChangeCoords(position.lat, position.lng);
      }
    });

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [leafletLoaded]);

  // Dynamically update circle radius and bounds when radius changes
  useEffect(() => {
    if (circleRef.current && window.L) {
      const r = typeof radiusMeters === 'number' && !isNaN(radiusMeters) && radiusMeters > 0 ? radiusMeters : 10;
      circleRef.current.setRadius(r);
      if (mapRef.current) {
        const bounds = circleRef.current.getBounds();
        mapRef.current.fitBounds(bounds, { padding: [20, 20] });
      }
    }
  }, [radiusMeters]);

  // Update marker and circle position when coordinates prop changes
  useEffect(() => {
    if (window.L && mapRef.current) {
      const newLatLng = new window.L.LatLng(latitude, longitude);
      if (markerRef.current) {
        const currentLatLng = markerRef.current.getLatLng();
        // Check with tolerance to avoid loops during live dragging
        if (Math.abs(currentLatLng.lat - latitude) > 0.000001 || Math.abs(currentLatLng.lng - longitude) > 0.000001) {
          markerRef.current.setLatLng(newLatLng);
          if (circleRef.current) {
            circleRef.current.setLatLng(newLatLng);
          }
        }
      }
    }
  }, [latitude, longitude]);

  return (
    <div className="relative w-full h-64 rounded-xl overflow-hidden border border-slate-200 shadow-inner bg-slate-100 z-10">
      {!leafletLoaded && (
        <div className="absolute inset-0 flex items-center justify-center space-x-2 text-slate-500 bg-slate-50">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span className="text-sm font-medium">Loading Map...</span>
        </div>
      )}
      <div ref={mapContainerRef} className="w-full h-full" />
    </div>
  );
}

export default LocationMap;
