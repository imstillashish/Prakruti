'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RpiData } from '@/types';
import { MAP_CONFIG, MAPBOX_ACCESS_TOKEN } from '@/lib/mapConfig';
import { getRpiMapGeoJson, RpiMapGeoJson } from '@/lib/api';
import { RotateCcw, ShieldCheck, Search, ZoomIn, ZoomOut, CheckCircle2, AlertTriangle } from '@/components/icons';
import { ModelEmblem } from '@/components/common/ModelEmblem';
import { ACCENT, BORDER, DATA, INK, SERIES, SURFACE } from '@/lib/palette';
interface RealTrustAtlasMapProps {
  stations: RpiData[];
  selectedCity?: string | null;
  onSelectCity?: (city: string) => void;
  className?: string;
  activeModelFilter?: string | null;
}

// Fixed base map — satellite when a Mapbox token is configured, OSM otherwise.
const BASE_TILE = MAPBOX_ACCESS_TOKEN ? 'satellite' : 'positron';

const MODEL_STYLE_MAP: Record<string, { hex: string; label: string }> = {
  ECMWF: { hex: SERIES.ECMWF, label: 'ECMWF IFS (European Centre)' },
  ICON: { hex: SERIES.ICON, label: 'ICON Seamless (DWD Germany)' },
  GFS: { hex: SERIES.GFS, label: 'GFS Global (NOAA / NCEP)' },
  GEM: { hex: SERIES.GEM, label: 'GEM Global (ECCC Canada)' },
  JMA: { hex: SERIES.JMA, label: 'JMA GSM (Japan)' },
  UKMO: { hex: SERIES.UKMO, label: 'UKMO Seamless (Met Office)' },
};

export default function RealTrustAtlasMap({
  stations,
  selectedCity,
  onSelectCity,
  className,
  activeModelFilter,
}: RealTrustAtlasMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [key: string]: L.Marker }>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [geoJsonData, setGeoJsonData] = useState<RpiMapGeoJson | null>(null);
  const [apiConnected, setApiConnected] = useState<boolean>(false);
  const [mapInteractive, setMapInteractive] = useState<boolean>(false);
  const [showPanScrim, setShowPanScrim] = useState<boolean>(false);
  const scrimTimerRef = useRef<number | null>(null);
  const isMapActiveRef = useRef<boolean>(false);

  // 1. Fetch GeoJSON from /api/rpi/map Map API
  useEffect(() => {
    let mounted = true;
    getRpiMapGeoJson()
      .then((data) => {
        if (mounted && data) {
          setGeoJsonData(data);
          setApiConnected(true);
        }
      })
      .catch(() => {
        if (mounted) setApiConnected(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // 2. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: MAP_CONFIG.defaultCenter,
      zoom: MAP_CONFIG.defaultZoom,
      minZoom: MAP_CONFIG.minZoom,
      maxZoom: MAP_CONFIG.maxZoom,
      maxBounds: [[6.0, 68.0], [38.0, 98.0]] as L.LatLngBoundsExpression,
      maxBoundsViscosity: 0.85,
      zoomControl: false,
      attributionControl: false,
    });

    const tileInfo = MAP_CONFIG.tiles[BASE_TILE];
    L.tileLayer(tileInfo.url, {
      maxZoom: tileInfo.maxZoom,
      tileSize: tileInfo.tileSize || 256,
      subdomains: ('subdomains' in tileInfo && tileInfo.subdomains) ? tileInfo.subdomains : 'abc',
    }).addTo(map);

    mapInstanceRef.current = map;

    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    if (!isDesktop && !isMapActiveRef.current) {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
    }

    const timer1 = setTimeout(() => map.invalidateSize(), 150);
    const timer2 = setTimeout(() => map.invalidateSize(), 500);

    const onResize = () => {
      map.invalidateSize();
      const desktop = window.innerWidth >= 1024;
      if (desktop || isMapActiveRef.current) {
        map.dragging.enable();
      } else {
        map.dragging.disable();
        map.scrollWheelZoom.disable();
      }
    };
    window.addEventListener('resize', onResize);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      if (scrimTimerRef.current != null) window.clearTimeout(scrimTimerRef.current);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    isMapActiveRef.current = mapInteractive;
    const map = mapInstanceRef.current;
    if (!map) return;
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    if (isDesktop || mapInteractive) {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
    } else {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
    }
  }, [mapInteractive]);

  // Combined Station Data from GeoJSON API or Props
  const displayStations: RpiData[] = useMemo(() => {
    let list: RpiData[] = stations;
    if (geoJsonData && geoJsonData.features && geoJsonData.features.length > 0) {
      list = geoJsonData.features.map((f) => ({
        city: f.properties.city,
        state: f.properties.state,
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        rpiScore: f.properties.rpiScore,
        priority: f.properties.priority,
        dominantModel: f.properties.dominantModel,
        rainfall: f.properties.rainfall,
        temperature: f.properties.temperature,
        wind: f.properties.wind,
        confidence: f.properties.confidence,
        rainRisk: Math.min(100, Math.round((f.properties.rainfall / 80) * 100)),
        heatRisk: Math.min(100, Math.max(0, Math.round(((f.properties.temperature - 25) / 20) * 100))),
        windRisk: Math.min(100, Math.round((f.properties.wind / 65) * 100)),
        modelWeights: f.properties.modelWeights,
        recommendations: [],
        updatedAt: geoJsonData.metadata.generatedAt,
      }));
    }
    if (activeModelFilter && activeModelFilter !== 'ALL') {
      return list.filter(
        (s: RpiData) => (s.dominantModel ?? '').toUpperCase() === activeModelFilter.toUpperCase()
      );
    }
    return list;
  }, [geoJsonData, stations, activeModelFilter]);

  // 3. Render Markers with Dominant-Model Color-Coding
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || displayStations.length === 0) return;

    // Clear old markers
    Object.values(markersRef.current).forEach((m) => m.remove());
    markersRef.current = {};

    const isDarkBg = BASE_TILE === 'satellite';

    displayStations.forEach((st) => {
      const isSelected = selectedCity?.toLowerCase() === st.city.toLowerCase();
      const dom = (st.dominantModel || 'ECMWF').toUpperCase();
      const modelStyle = MODEL_STYLE_MAP[dom] || MODEL_STYLE_MAP['ECMWF'];
      const color = modelStyle.hex;

      const markerHtml = `
        <div class="relative flex items-center justify-center group cursor-pointer" style="width: 44px; height: 44px;">
          ${
            isSelected
              ? `<div class="absolute inset-0 rounded-md border-2" style="border-color: ${color};"></div>`
              : ''
          }

          <!-- Square chip carrying the model initial: shape, not a floating dot -->
          <div class="relative ${
            isSelected ? 'w-6 h-6 ring-2 ring-white' : 'w-5 h-5'
          } rounded-sm flex items-center justify-center transition-all duration-200" style="background-color: ${color};">
            <span class="text-[11.5px] font-bold text-white leading-none">${dom[0]}</span>
          </div>

          <!-- Station Tag -->
          <div class="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded text-[12px] font-bold border pointer-events-none transition-all ${
            isSelected
              ? 'bg-foreground text-white border-foreground z-30'
              : isDarkBg
              ? 'bg-foreground text-white border-foreground'
              : 'bg-popover text-popover-foreground border-border'
          }">
            <span>${st.city}</span>
            <span class="ml-1 text-[11.5px] font-semibold" style="color: ${isSelected || isDarkBg ? INK.onPrimary : color};">${dom}</span>
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-model-trust-marker',
        html: markerHtml,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      const marker = L.marker([st.lat, st.lon], { icon: customIcon }).addTo(map);

      // Station Detail Popup
      const popupHtml = `
        <div style="font-family: inherit; min-width: 205px; padding: 4px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; border-bottom: 1px solid ${BORDER.hairline}; padding-bottom: 4px;">
            <strong style="font-size: 13px; color: ${INK.primary};">${st.city}</strong>
            <span style="font-size: 12px; font-weight: 700; color: ${ACCENT.pressed}; background: ${ACCENT.soft}; padding: 2px 6px; border-radius: 9999px;">${st.state}</span>
          </div>
          <div style="margin-bottom: 6px;">
            <span style="font-size: 12px; color: ${INK.secondary}; display: block;">Most-trusted model here:</span>
            <span style="font-size: 12.5px; font-weight: 700; color: ${color};">${dom} (${modelStyle.label.split(' ')[0]})</span>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 8px; font-size: 12px; background: ${SURFACE.card}; padding: 6px; border-radius: 8px; border: 1px solid ${BORDER.hairline};">
            <div><span style="color: ${INK.secondary}; font-size: 11.5px; display: block;">Risk score</span><strong style="font-size: 12px; color: ${INK.primary};">${st.rpiScore}/100</strong></div>
            <div><span style="color: ${INK.secondary}; font-size: 11.5px; display: block;">Agreement / Conf.</span><strong style="font-size: 12px; color: ${DATA.okText};">${st.confidence}%</strong></div>
            <div><span style="color: ${INK.secondary}; font-size: 11.5px; display: block;">Rainfall</span><strong style="font-size: 12px; color: ${DATA.rain};">${st.rainfall} mm</strong></div>
            <div><span style="color: ${INK.secondary}; font-size: 11.5px; display: block;">Temp</span><strong style="font-size: 12px; color: ${DATA.watch};">${st.temperature}°C</strong></div>
          </div>
          <div style="margin-top: 6px; font-size: 11.5px; color: ${INK.secondary}; text-align: center;">Click to inspect station dossier</div>
        </div>
      `;

      marker.bindPopup(popupHtml, {
        closeButton: true,
        offset: [0, -10],
      });

      marker.on('click', () => {
        map.flyTo([st.lat, st.lon], 8, { duration: 1.2 });
        if (onSelectCity) onSelectCity(st.city);
      });

      markersRef.current[st.city] = marker;
    });
  }, [displayStations, selectedCity, onSelectCity]);

  // 4. Auto Pan / Zoom to Selected City
  useEffect(() => {
    if (!selectedCity || !mapInstanceRef.current) return;
    const match = displayStations.find((s) => s.city.toLowerCase() === selectedCity.toLowerCase());
    if (match) {
      mapInstanceRef.current.flyTo([match.lat, match.lon], 8, { duration: 1.2 });
      const m = markersRef.current[match.city];
      if (m) m.openPopup();
    }
  }, [selectedCity, displayStations]);

  // Handle Search Input
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const match = displayStations.find((s) =>
      s.city.toLowerCase().includes(searchQuery.toLowerCase().trim())
    );
    if (match) {
      mapInstanceRef.current?.flyTo([match.lat, match.lon], 8, { duration: 1.2 });
      const m = markersRef.current[match.city];
      if (m) m.openPopup();
      if (onSelectCity) onSelectCity(match.city);
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg border border-border ${className || 'h-[560px]'}`}
      onTouchStart={(e) => {
        if (!mapInteractive && e.touches.length === 1 && window.innerWidth < 1024) {
          setShowPanScrim(true);
          if (scrimTimerRef.current != null) window.clearTimeout(scrimTimerRef.current);
          scrimTimerRef.current = window.setTimeout(() => setShowPanScrim(false), 1200);
        }
      }}
    >
      <div
        ref={mapContainerRef}
        className={`w-full h-full z-0 ${!mapInteractive ? 'map-touch-guard lg:pointer-events-auto' : ''}`}
      />

      {showPanScrim && !mapInteractive && (
        <div className="map-touch-overlay pointer-events-none lg:hidden">
          <div className="rounded-lg border border-border bg-card/95 px-4 py-2.5 text-center text-xs font-medium text-foreground shadow-sm">
            Tap Explore map to pan or zoom the trust atlas
          </div>
        </div>
      )}

      {/* Top Floating Bar: Map API Status & Station Search */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 max-w-[calc(100%-5rem)]">
        <form onSubmit={handleSearch} className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Station / District..."
            aria-label="Search station on map"
            className="w-44 sm:w-56 min-h-[44px] lg:min-h-[34px] pl-8 pr-3 rounded-md text-xs font-mono bg-card border border-border text-foreground placeholder-muted-foreground focus:outline-none focus:border-action"
          />
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </form>

        <div className="hidden sm:flex px-2.5 py-1.5 rounded-full bg-card border border-border items-center gap-1.5 text-[12px] font-mono font-medium text-muted-foreground">
          {apiConnected ? (
            <CheckCircle2 size={12} className="text-success shrink-0" />
          ) : (
            <AlertTriangle size={12} className="text-warning shrink-0" />
          )}
          <span>{MAPBOX_ACCESS_TOKEN ? 'Mapbox API' : 'Leaflet CartoDB'}</span>
        </div>
      </div>

      {/* Top Right Floating Controls: Zoom, Reset & Mobile Pan Unlock */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-1.5">
        <button
          type="button"
          onClick={() => setMapInteractive((v) => !v)}
          className={`lg:hidden min-h-[44px] px-3 rounded-md border text-xs font-medium transition-colors touch-manipulation ${
            mapInteractive
              ? 'bg-action text-white border-action'
              : 'bg-card text-foreground border-border'
          }`}
        >
          {mapInteractive ? 'Lock map' : 'Explore map'}
        </button>

        {/* Zoom & Reset Buttons (>=44x44px touch targets) */}
        <div className="flex flex-col rounded-md border border-border bg-card overflow-hidden">
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomIn()}
            className="w-11 h-11 text-foreground hover:bg-secondary flex items-center justify-center transition-colors cursor-pointer border-b border-border touch-manipulation"
            aria-label="Zoom in"
            title="Zoom In"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomOut()}
            className="w-11 h-11 text-foreground hover:bg-secondary flex items-center justify-center transition-colors cursor-pointer border-b border-border touch-manipulation"
            aria-label="Zoom out"
            title="Zoom Out"
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              mapInstanceRef.current?.flyTo(MAP_CONFIG.defaultCenter, MAP_CONFIG.defaultZoom, { duration: 1.2 });
            }}
            className="w-11 h-11 text-foreground hover:bg-secondary flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
            aria-label="Reset map view"
            title="Reset View"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* Bottom Floating Legend Bar */}
      <div className="absolute bottom-3 left-3 right-3 sm:right-auto z-20 px-3 py-2 rounded-md bg-card border border-border flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5 text-muted-foreground font-semibold text-[12px]">
          <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" />
          <span>Dominant Model</span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 font-mono">
          {(['ECMWF', 'ICON', 'GFS', 'GEM'] as const).map((key) => (
            <div key={key} className="flex items-center gap-1">
              <ModelEmblem method={key.toLowerCase()} size={13} />
              <span
                className="w-3 h-1.5 rounded-xs border border-border/60 shadow-2xs shrink-0"
                style={{ backgroundColor: SERIES[key] }}
              />
              <span className="text-foreground text-[12px]">{key}</span>
            </div>
          ))}
        </div>
        <span className="hidden md:inline text-[12px] text-muted-foreground">
          Each marker is colored by the model that forecasts it best
        </span>
      </div>
    </div>
  );
}
