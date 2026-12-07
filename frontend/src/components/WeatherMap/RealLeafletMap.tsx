'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getCityForecastsData, getForecast, type ForecastRecord } from '@/lib/api';
import type { CityForecast, LeadTime } from '@/types';
import { MAP_CONFIG, MAPBOX_ACCESS_TOKEN } from '@/lib/mapConfig';
import { RotateCcw, ZoomIn, ZoomOut } from '@/components/icons';
import { LoadingState } from '@/components/ui/LoadingState';
import { ACCENT, BORDER, DATA, INK, SURFACE, seriesColor } from '@/lib/palette';

interface RealLeafletMapProps {
  leadTime?: LeadTime;
  selectedCity?: string | null;
  onSelectCity?: (city: CityForecast) => void;
  isMapActive?: boolean;
  fillHeight?: boolean;
}

const LEAD_HOUR_OFFSET: Record<LeadTime, number> = {
  '6h': 6,
  '12h': 12,
  '24h': 24,
  '48h': 48,
  '72h': 71,
};

// Fixed base map: satellite when a Mapbox token is configured, OSM otherwise.
const BASE_TILE = MAPBOX_ACCESS_TOKEN ? 'satellite' : 'osm';

function deriveRisk(rain: number, temp: number, wind: number): CityForecast['risk'] {
  if (rain > 50 || wind > 35 || temp > 40) return 'severe';
  if (rain > 30 || wind > 25) return 'high';
  if (rain > 10 || wind > 15) return 'moderate';
  return 'low';
}

export default function RealLeafletMap({
  leadTime = '24h',
  selectedCity,
  onSelectCity,
  isMapActive = false,
  fillHeight = false,
}: RealLeafletMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const isMapActiveRef = useRef(isMapActive);

  const [hoveredCityName, setHoveredCityName] = useState<string | null>(null);
  const [cities, setCities] = useState<CityForecast[]>([]);
  const [forecasts, setForecasts] = useState<ForecastRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [showPanScrim, setShowPanScrim] = useState(false);
  const scrimTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([getCityForecastsData(), getForecast().catch(() => [] as ForecastRecord[])])
      .then(([cityData, forecastData]) => {
        if (!mounted) return;
        setCities(cityData);
        setForecasts(forecastData);
        setIsLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setIsError(true);
        setIsLoading(false);
      });
    return () => {
      mounted = false;
      if (scrimTimerRef.current != null) window.clearTimeout(scrimTimerRef.current);
    };
  }, []);

  // Index forecast rows per city so switching 6h..72h updates station values cleanly.
  const forecastByCity = useMemo(() => {
    const map = new Map<string, ForecastRecord[]>();
    for (const rec of forecasts) {
      const key = rec.city?.trim().toLowerCase();
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(rec);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.datetime.localeCompare(b.datetime));
    }
    return map;
  }, [forecasts]);

  const displayedCities = useMemo(() => {
    const offset = LEAD_HOUR_OFFSET[leadTime] ?? 24;
    return cities.map((city) => {
      const series = forecastByCity.get(city.city.toLowerCase());
      if (!series || series.length === 0) return city;
      const row = series[Math.min(offset, series.length - 1)];
      const rainfall = Math.round((row.blend_rainfall ?? row.rainfall ?? city.rainfall) * 10) / 10;
      const temperature = Math.round((row.blend_temperature ?? row.temperature ?? city.temperature) * 10) / 10;
      const wind = Math.round((row.blend_wind_speed ?? row.wind_speed ?? city.wind) * 10) / 10;
      return {
        ...city,
        rainfall,
        temperature,
        wind,
        risk: deriveRisk(rainfall, temperature, wind),
      };
    });
  }, [cities, forecastByCity, leadTime]);

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: MAP_CONFIG.defaultCenter,
      zoom: MAP_CONFIG.defaultZoom,
      minZoom: MAP_CONFIG.minZoom,
      maxZoom: MAP_CONFIG.maxZoom,
      zoomControl: false,
      attributionControl: false,
    });

    const tileInfo = MAP_CONFIG.tiles[BASE_TILE];

    L.tileLayer(tileInfo.url, {
      maxZoom: tileInfo.maxZoom,
      tileSize: 256,
      subdomains: 'subdomains' in tileInfo && tileInfo.subdomains ? tileInfo.subdomains : 'abc',
    }).addTo(map);

    mapInstanceRef.current = map;

    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    if (!isDesktop && !isMapActiveRef.current) {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
    }

    const timer1 = window.setTimeout(() => map.invalidateSize(), 100);
    const timer2 = window.setTimeout(() => map.invalidateSize(), 400);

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
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
      window.removeEventListener('resize', onResize);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Sync dragging state when isMapActive prop changes
  useEffect(() => {
    isMapActiveRef.current = isMapActive;
    const map = mapInstanceRef.current;
    if (!map) return;

    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    if (isDesktop || isMapActive) {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
    } else {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
    }
  }, [isMapActive]);

  // 2. Render Synoptic Weather Station Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    Object.values(markersRef.current).forEach((m) => m.remove());
    markersRef.current = {};

    const isDarkBg = BASE_TILE === 'satellite';

    displayedCities.forEach((city) => {
      const color = city.rainfall > 50 ? DATA.rainDark : DATA.rain;
      const text = `${city.rainfall} mm`;
      const isSelected = selectedCity ? city.city.toLowerCase() === selectedCity.toLowerCase() : false;

      const customIcon = L.divIcon({
        className: 'custom-weather-marker',
        html: `
          <div class="relative flex items-center justify-center group cursor-pointer" style="width: 44px; height: 44px;">
            ${isSelected ? `<div class="absolute inset-0 rounded-md border-2 border-action bg-card/40"></div>` : ''}
            <div class="relative ${isSelected ? 'w-4 h-4' : 'w-2.5 h-2.5'} rounded-sm border border-card flex items-center justify-center" style="background-color: ${color};"></div>
            <div class="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-md text-xs font-semibold tracking-tight border pointer-events-none ${
              isSelected
                ? 'bg-foreground text-primary-foreground border-card z-30'
                : isDarkBg
                ? 'bg-foreground text-primary-foreground border-card/20'
                : 'bg-popover text-popover-foreground border-border'
            }">
              <span>${city.city}</span>
              <span class="ml-1 opacity-85 text-xs font-medium" style="color: ${isSelected || isDarkBg ? INK.onPrimary : DATA.rain};">${text}</span>
            </div>
          </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      const marker = L.marker([city.lat, city.lon], { icon: customIcon }).addTo(map);

      const popupContent = `
        <div style="font-family: inherit; min-width: 185px; padding: 4px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px; border-bottom: 1px solid ${BORDER.hairline}; padding-bottom: 4px;">
            <span style="font-weight: 600; font-size: 13px; color: ${INK.primary};">${city.city}</span>
            <span style="font-size: 11.5px; font-weight: 600; color: ${ACCENT.pressed}; background: ${ACCENT.soft}; padding: 2px 7px; border-radius: 9999px;">${city.state}</span>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; font-size: 12px;">
            <div><span style="color: ${INK.secondary}; font-size: 11.5px; display: block;">Rainfall</span><strong style="color: ${DATA.rain}; font-size: 12px;">${city.rainfall} mm</strong></div>
            <div><span style="color: ${INK.secondary}; font-size: 11.5px; display: block;">Temp</span><strong style="color: ${DATA.watch}; font-size: 12px;">${city.temperature}°C</strong></div>
            <div><span style="color: ${INK.secondary}; font-size: 11.5px; display: block;">Wind</span><strong style="color: ${DATA.wind}; font-size: 12px;">${city.wind} km/h</strong></div>
            <div><span style="color: ${INK.secondary}; font-size: 11.5px; display: block;">Confidence</span><strong style="color: ${DATA.okText}; font-size: 12px;">${city.confidence}%${city.confidenceLabel ? ' (' + city.confidenceLabel + ')' : ''}</strong></div>
          </div>
          <div style="margin-top: 6px; padding-top: 4px; border-top: 1px solid ${BORDER.hairline}; font-size: 12px; color: ${INK.secondary}; display: flex; justify-content: space-between;">
            <span>Lead model</span>
            <strong style="color: ${seriesColor(city.dominantModel)};">${city.dominantModel}</strong>
          </div>
          ${city.explanation ? `
          <div style="margin-top: 4px; font-size: 11.5px; color: ${INK.secondary}; background: ${SURFACE.background}; padding: 5px 7px; border-radius: 6px; border: 1px solid ${BORDER.hairline}; line-height: 1.35;">
            &ldquo;${city.explanation}&rdquo;
          </div>` : ''}
        </div>
      `;
      marker.bindPopup(popupContent, {
        closeButton: true,
        offset: [0, -12],
      });

      marker.on('mouseover', () => {
        setHoveredCityName(city.city);
      });

      marker.on('mouseout', () => {
        setHoveredCityName((prev) => (prev === city.city ? null : prev));
      });

      marker.on('click', () => {
        map.flyTo([city.lat, city.lon], 9, {
          duration: 1.1,
          easeLinearity: 0.25,
        });
        setHoveredCityName(city.city);
        marker.openPopup();
        if (onSelectCity) onSelectCity(city);
      });

      markersRef.current[city.city] = marker;
    });
  }, [onSelectCity, displayedCities, selectedCity]);

  // 3. Smooth FlyTo Zoom & Open Popup when selectedCity changes externally
  useEffect(() => {
    if (!selectedCity || !mapInstanceRef.current) return;
    const target = displayedCities.find((c) => c.city.toLowerCase() === selectedCity.toLowerCase());
    if (target) {
      mapInstanceRef.current.flyTo([target.lat, target.lon], 9, {
        duration: 1.1,
        easeLinearity: 0.25,
      });
      const marker = markersRef.current[target.city];
      if (marker) {
        marker.openPopup();
      }
    }
  }, [selectedCity, displayedCities]);

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();
  const handleReset = () => {
    mapInstanceRef.current?.flyTo(MAP_CONFIG.defaultCenter, MAP_CONFIG.defaultZoom, {
      duration: 1.1,
    });
    setHoveredCityName(null);
  };

  // Single-finger drag hint on touch viewports when map panning is locked.
  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isMapActive || typeof window === 'undefined' || window.innerWidth >= 1024) return;
    if (e.touches.length === 1) {
      setShowPanScrim(true);
      if (scrimTimerRef.current != null) window.clearTimeout(scrimTimerRef.current);
      scrimTimerRef.current = window.setTimeout(() => setShowPanScrim(false), 1200);
    } else if (e.touches.length >= 2) {
      setShowPanScrim(false);
    }
  };

  const activeCardCity = useMemo(() => {
    if (hoveredCityName) {
      const hovered = displayedCities.find((c) => c.city.toLowerCase() === hoveredCityName.toLowerCase());
      if (hovered) return hovered;
    }
    if (selectedCity) {
      const selected = displayedCities.find((c) => c.city.toLowerCase() === selectedCity.toLowerCase());
      if (selected) return selected;
    }
    return displayedCities[0] ?? null;
  }, [displayedCities, hoveredCityName, selectedCity]);

  return (
    <div
      onTouchMove={handleTouchMove}
      className={
        fillHeight
          ? `relative w-full h-[240px] sm:h-[360px] lg:h-full overflow-hidden rounded-b-lg border-t border-border ${isMapActive ? 'touch-none' : 'touch-pan-y'}`
          : `relative w-full h-[240px] sm:h-[360px] lg:h-[460px] overflow-hidden rounded-b-lg border-t border-border ${isMapActive ? 'touch-none' : 'touch-pan-y'}`
      }
    >
      {/* Map Element */}
      <div
        ref={mapContainerRef}
        className={`w-full h-full z-0 ${isMapActive ? '' : 'touch-pan-y lg:touch-auto'}`}
      />

      {/* Loading & Error states */}
      {isLoading && (
        <div className="absolute inset-0 z-[550] bg-card/90">
          <LoadingState
            label="Loading synoptic map"
            hint="45 station markers · India"
            rows={4}
            className="h-full border-0 rounded-none"
          />
        </div>
      )}

      {!isLoading && isError && (
        <div className="absolute inset-x-4 top-16 z-[550] rounded-md border border-destructive/30 bg-card/95 px-3 py-2 text-xs text-destructive shadow-sm">
          Station layer unavailable right now. Showing base map until the next cycle arrives.
        </div>
      )}

      {/* Editorial scrim alert for single-finger scroll protection (<1024px) */}
      {showPanScrim && !isMapActive && (
        <div
          role="status"
          aria-live="polite"
          className="lg:hidden pointer-events-none absolute inset-0 z-[560] flex items-center justify-center bg-foreground/25 backdrop-blur-[1px] px-4 transition-opacity duration-200"
        >
          <span className="rounded-md border border-border bg-card/95 px-3 py-2 text-xs font-medium text-foreground shadow-md text-center">
            Use two fingers to pan or zoom, or tap Explore map
          </span>
        </div>
      )}

      {/* Floating Map Controls Bar */}
      <div className={`absolute ${isMapActive ? 'top-16 lg:top-4' : 'top-3 sm:top-4'} right-3 lg:right-4 z-[500] flex flex-col gap-2 font-mono transition-all`}>
        <div className="flex flex-col self-start bg-card p-1 shadow-md border border-border rounded-md">
          <button
            onClick={handleZoomIn}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center p-1.5 hover:bg-secondary text-foreground transition-colors rounded-md touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            title="Zoom in"
            aria-label="Zoom in"
            type="button"
          >
            <ZoomIn size={15} />
          </button>
          <div className="h-px bg-border" />
          <button
            onClick={handleZoomOut}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center p-1.5 hover:bg-secondary text-foreground transition-colors rounded-md touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            title="Zoom out"
            aria-label="Zoom out"
            type="button"
          >
            <ZoomOut size={15} />
          </button>
          <div className="h-px bg-border" />
          <button
            onClick={handleReset}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center p-1.5 hover:bg-secondary text-muted-foreground hover:text-data-ok-text transition-colors rounded-md touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            title="Reset to All-India view"
            aria-label="Reset map view"
            type="button"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {/* Floating Selected/Hovered Station Card */}
      {activeCardCity && (
        <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 z-[500] p-3.5 sm:p-4 shadow-lg border border-border max-w-[230px] sm:max-w-[280px] bg-card font-mono rounded-lg">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <span className="text-sm sm:text-base font-semibold tracking-tight text-foreground">
              {activeCardCity.city}
            </span>
            <span className="text-xs text-muted-foreground truncate">{activeCardCity.state}</span>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div>
              <span className="text-muted-foreground block text-xs">Rainfall</span>
              <span className="font-semibold text-data-rain text-sm tabular-nums">{activeCardCity.rainfall} mm</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-xs">Temperature</span>
              <span className="font-semibold text-foreground text-sm tabular-nums">{activeCardCity.temperature}°C</span>
            </div>
            <div className="hidden sm:block">
              <span className="text-muted-foreground block text-xs">Wind</span>
              <span className="font-semibold text-foreground text-sm tabular-nums">{activeCardCity.wind} km/h</span>
            </div>
            <div className="hidden sm:block">
              <span className="text-muted-foreground block text-xs">Confidence</span>
              <span className="font-semibold text-foreground text-sm tabular-nums">{activeCardCity.confidence}%</span>
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-border text-xs text-muted-foreground flex items-center justify-between">
            <span>Lead model</span>
            <span className="font-semibold text-foreground">{activeCardCity.dominantModel}</span>
          </div>
        </div>
      )}

      {/* Leaflet CSS Overrides to Prevent Tailwind img Reset Collisions */}
      <style jsx global>{`
        .custom-weather-marker {
          background: transparent !important;
          border: none !important;
        }
        .leaflet-container {
          font-family: inherit !important;
          background: var(--card) !important;
        }
        .leaflet-container img,
        .leaflet-tile-container img,
        .leaflet-tile {
          max-width: none !important;
          max-height: none !important;
          width: 256px !important;
          height: 256px !important;
          box-shadow: none !important;
          border: none !important;
          border-radius: 0 !important;
        }
      `}</style>
    </div>
  );
}
