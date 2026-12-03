import React, { useState, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';

// Self-contained dynamic Leaflet map component to prevent SSR/compilation issues in React 19
function LocationMap({ latitude, longitude, radiusMeters, rawPings = [], isTransit = false, onChangeCoords }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const pingsLayerRef = useRef(null);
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

    const hasValidCoords = latitude != null && !isNaN(Number(latitude)) && Number(latitude) !== 0;
    const initialLat = hasValidCoords
      ? Number(latitude)
      : (rawPings[0] ? Number(rawPings[0].latitude) : 0);
    const initialLng = hasValidCoords
      ? Number(longitude)
      : (rawPings[0] ? Number(rawPings[0].longitude) : 0);

    const map = L.map(mapContainerRef.current).setView([initialLat, initialLng], 14);
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);

    // Set up click listener on map to allow placing/moving the location pin
    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        const marker = L.marker([lat, lng], { draggable: true }).addTo(map);
        markerRef.current = marker;
        marker.on('drag', () => {
          const pos = marker.getLatLng();
          if (circleRef.current) circleRef.current.setLatLng(pos);
          if (onChangeCoords) onChangeCoords(pos.lat, pos.lng);
        });
      }

      if (circleRef.current) {
        circleRef.current.setLatLng([lat, lng]);
      } else {
        const initialRadius = typeof radiusMeters === 'number' && !isNaN(radiusMeters) && radiusMeters > 0 ? radiusMeters : 150;
        const circle = L.circle([lat, lng], {
          color: '#3b82f6',
          fillColor: '#3b82f6',
          fillOpacity: 0.15,
          radius: initialRadius
        }).addTo(map);
        circleRef.current = circle;
      }

      if (onChangeCoords) {
        onChangeCoords(lat, lng);
      }
    });

    if (!isTransit) {
      if (hasValidCoords) {
        // Create marker
        const marker = L.marker([initialLat, initialLng], { draggable: true }).addTo(map);
        markerRef.current = marker;

        // Create radius circle
        const initialRadius = typeof radiusMeters === 'number' && !isNaN(radiusMeters) && radiusMeters > 0 ? radiusMeters : 10;
        const circle = L.circle([initialLat, initialLng], {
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
      }
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markerRef.current = null;
      circleRef.current = null;
      pingsLayerRef.current = null;
    };
  }, [leafletLoaded]);

  // Dynamically update circle radius and bounds when radius changes
  useEffect(() => {
    if (circleRef.current && window.L && circleRef.current._map) {
      const r = typeof radiusMeters === 'number' && !isNaN(radiusMeters) && radiusMeters > 0 ? radiusMeters : 150;
      circleRef.current.setRadius(r);
      if (mapRef.current) {
        try {
          const bounds = circleRef.current.getBounds();
          if (bounds && bounds.isValid && bounds.isValid()) {
            mapRef.current.fitBounds(bounds, { padding: [25, 25] });
          }
        } catch (e) {
          // Circle not attached to map yet
        }
      }
    }
  }, [radiusMeters]);

  // Update marker, circle position, and map zoom/center when coordinates prop changes
  useEffect(() => {
    if (!window.L || !mapRef.current) return;

    if (isTransit) {
      // For transit blocks, remove location marker and radius circle
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
      return;
    }

    if (latitude != null && longitude != null && !isNaN(Number(latitude)) && !isNaN(Number(longitude))) {
      const newLatLng = new window.L.LatLng(latitude, longitude);
      if (markerRef.current) {
        const currentLatLng = markerRef.current.getLatLng();
        // Check with tolerance to avoid loops during live dragging
        if (Math.abs(currentLatLng.lat - latitude) > 0.000001 || Math.abs(currentLatLng.lng - longitude) > 0.000001) {
          markerRef.current.setLatLng(newLatLng);
          if (circleRef.current) {
            circleRef.current.setLatLng(newLatLng);
            try {
              if (circleRef.current._map) {
                const bounds = circleRef.current.getBounds();
                if (bounds && bounds.isValid && bounds.isValid()) {
                  mapRef.current.fitBounds(bounds, { padding: [25, 25] });
                }
              }
            } catch (e) {
              // Ignore if map unmounted
            }
          } else {
            mapRef.current.setView(newLatLng, 15);
          }
        }
      } else {
        const marker = window.L.marker(newLatLng, { draggable: true }).addTo(mapRef.current);
        markerRef.current = marker;
        const initialRadius = typeof radiusMeters === 'number' && !isNaN(radiusMeters) && radiusMeters > 0 ? radiusMeters : 150;
        const circle = window.L.circle(newLatLng, {
          color: '#3b82f6',
          fillColor: '#3b82f6',
          fillOpacity: 0.15,
          radius: initialRadius
        }).addTo(mapRef.current);
        circleRef.current = circle;
        try {
          const bounds = circle.getBounds();
          if (bounds && bounds.isValid && bounds.isValid()) {
            mapRef.current.fitBounds(bounds, { padding: [25, 25] });
          }
        } catch (e) {
          // Ignore
        }

        marker.on('drag', () => {
          const pos = marker.getLatLng();
          if (circleRef.current) circleRef.current.setLatLng(pos);
          if (onChangeCoords) onChangeCoords(pos.lat, pos.lng);
        });
      }
    }
  }, [latitude, longitude, isTransit]);

  // Render raw location pings on the map
  useEffect(() => {
    if (!leafletLoaded || !mapRef.current || !window.L) return;
    const L = window.L;

    if (pingsLayerRef.current) {
      pingsLayerRef.current.remove();
      pingsLayerRef.current = null;
    }

    if (!rawPings || rawPings.length === 0) return;

    const sortedPings = [...rawPings].sort((a, b) => {
      const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return tA - tB;
    });

    const group = L.layerGroup();
    const lineCoords = [];

    sortedPings.forEach(ping => {
      const lat = Number(ping.latitude);
      const lng = Number(ping.longitude);
      if (isNaN(lat) || isNaN(lng)) return;

      lineCoords.push([lat, lng]);

      let formattedDateStr = '';
      if (ping.timestamp) {
        const d = new Date(ping.timestamp);
        if (!isNaN(d.getTime())) {
          formattedDateStr = d.toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            second: '2-digit',
            hour12: true
          });
        }
      }

      const circleMarker = L.circleMarker([lat, lng], {
        radius: isTransit ? 6 : 5,
        color: isTransit ? '#d97706' : '#ef4444',
        fillColor: isTransit ? '#fbbf24' : '#f87171',
        fillOpacity: 0.9,
        weight: 1.5,
        zIndexOffset: 1000
      });

      const popupContent = `
        <div style="font-family: system-ui, -apple-system, sans-serif; padding: 4px 6px; min-width: 140px; text-align: left;">
          <div style="font-weight: 700; font-size: 12px; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; margin-bottom: 4px;">
            📍 ${ping.name ? ping.name.trim() : 'GPS Ping'}
          </div>
          <div style="font-size: 11px; font-weight: 600; color: #2563eb; margin-top: 2px;">
            ⏰ ${formattedDateStr || 'Unknown Time'}
          </div>
          <div style="font-size: 10px; font-family: monospace; color: #64748b; margin-top: 3px;">
            🌐 ${lat.toFixed(5)}, ${lng.toFixed(5)}
          </div>
          ${ping.speed != null ? `<div style="font-size: 10px; color: #475569; margin-top: 2px;">🚀 Speed: ${Number(ping.speed).toFixed(1)} m/s</div>` : ''}
        </div>
      `;

      circleMarker.bindPopup(popupContent);
      circleMarker.on('click', (e) => {
        if (window.L && window.L.DomEvent) {
          window.L.DomEvent.stopPropagation(e);
        }
      });
      circleMarker.addTo(group);
    });

    if (lineCoords.length > 1) {
      const polyline = L.polyline(lineCoords, {
        color: isTransit ? '#f59e0b' : '#f43f5e',
        weight: 3,
        dashArray: '6, 6',
        opacity: 0.85
      });
      polyline.addTo(group);
    }

    group.addTo(mapRef.current);
    pingsLayerRef.current = group;

    if (!isTransit && circleRef.current && circleRef.current._map) {
      try {
        const bounds = circleRef.current.getBounds();
        if (bounds && bounds.isValid && bounds.isValid()) {
          mapRef.current.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
        }
      } catch (e) {
        // Ignore
      }
    } else if (isTransit && lineCoords.length > 0) {
      if (lineCoords.length === 1) {
        mapRef.current.setView(lineCoords[0], 16);
      } else {
        const bounds = L.latLngBounds(lineCoords);
        if (bounds && bounds.isValid && bounds.isValid()) {
          mapRef.current.fitBounds(bounds, { padding: [30, 30] });
        }
      }
    }
  }, [leafletLoaded, rawPings, isTransit]);

  return (
    <div className="relative w-full h-64 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-inner bg-slate-100 dark:bg-slate-800 z-10">
      {!leafletLoaded && (
        <div className="absolute inset-0 flex items-center justify-center space-x-2 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
          <span className="text-sm font-medium">Loading Map...</span>
        </div>
      )}
      <div ref={mapContainerRef} className="w-full h-full" />
    </div>
  );
}

export default LocationMap;
