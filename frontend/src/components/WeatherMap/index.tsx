'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { MapPin, Info, Lock, Pointer } from '@/components/icons';
import { AnimatedTabs, type AnimatedTabItem } from '@/components/ui/animated-tabs';
import { LoadingState } from '@/components/ui/LoadingState';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { CityForecast, LeadTime } from '@/types';

// Dynamically import Leaflet with SSR disabled
const RealLeafletMap = dynamic(() => import('./RealLeafletMap'), {
  ssr: false,
  loading: () => (
    <LoadingState
      label="Loading synoptic map"
      hint="45 station markers · India"
      rows={4}
      className="h-[240px] sm:h-[360px] lg:h-[480px]"
    />
  ),
});

const LEAD_TABS: readonly AnimatedTabItem<LeadTime>[] = [
  { id: '6h', label: '6h' },
  { id: '12h', label: '12h' },
  { id: '24h', label: '24h' },
  { id: '48h', label: '48h' },
  { id: '72h', label: '72h' },
];

interface WeatherMapProps {
  selectedCity?: string | null;
  onSelectCity?: (city: CityForecast) => void;
  /** Stretch to the grid row height (Forecast page pairs it with a taller
      panel). Below lg the map keeps its fixed viewport heights. */
  fillHeight?: boolean;
}

export function WeatherMap({ selectedCity, onSelectCity, fillHeight }: WeatherMapProps) {
  const [leadTime, setLeadTime] = useState<LeadTime>('24h');
  const [isMapActive, setIsMapActive] = useState(false);

  const infoTrigger = (
    <button
      type="button"
      aria-label="About the map"
      className="flex min-h-[44px] min-w-[44px] pointer-fine:min-h-0 pointer-fine:min-w-0 pointer-fine:size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring touch-manipulation"
    >
      <Info size={15} />
    </button>
  );

  const infoContent = (
    <div className="max-w-56 text-xs">
      <span className="font-semibold text-foreground">Map coverage</span>
      <p className="mt-1 text-muted-foreground">
        Station forecasts georeferenced across 45 Indian monitoring hubs. Switch lead times to preview expected conditions.
      </p>
    </div>
  );

  return (
    <section className={`rounded-lg border border-border bg-card overflow-hidden${fillHeight ? ' flex flex-col h-full' : ''}`}>
      {/* Map header */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 border-b border-border">
        <div className="flex min-w-0 items-center gap-2">
          <MapPin size={16} className="shrink-0 text-action" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">India weather map</h2>
            <p className="text-xs text-muted-foreground">45 stations · {leadTime} lead view</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 max-w-full">
          <AnimatedTabs
            tabs={LEAD_TABS}
            activeTab={leadTime}
            onChange={setLeadTime}
            layoutId={fillHeight ? 'weather-map-lead-fill' : 'weather-map-lead'}
            variant="segment"
            size="sm"
            ariaLabel="Forecast lead time"
          />

          <span className="hidden md:inline-flex">
            <Tooltip>
              <TooltipTrigger asChild>{infoTrigger}</TooltipTrigger>
              <TooltipContent className="p-2.5">{infoContent}</TooltipContent>
            </Tooltip>
          </span>
          <span className="md:hidden">
            <Popover>
              <PopoverTrigger asChild>{infoTrigger}</PopoverTrigger>
              <PopoverContent className="w-60 p-2.5">{infoContent}</PopoverContent>
            </Popover>
          </span>
        </div>
      </div>

      {/* Map Body Container with Touch-Trap Protection */}
      <div className={`relative w-full overflow-hidden${fillHeight ? ' flex-1 min-h-0' : ''}`}>
        <RealLeafletMap
          leadTime={leadTime}
          selectedCity={selectedCity}
          onSelectCity={onSelectCity}
          isMapActive={isMapActive}
          fillHeight={fillHeight}
        />

        {/* Mobile keeps the map visible while the page owns vertical scrolling.
            One small control switches between reading and exploring. */}
        {!isMapActive && (
          <div className="lg:hidden absolute top-3 left-3 z-[600]">
            <button
              type="button"
              onClick={() => setIsMapActive(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-card/95 px-3 text-xs font-semibold text-foreground shadow-md border border-border active:scale-95 transition-transform cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Pointer size={15} className="text-action" />
              <span>Explore map</span>
            </button>
          </div>
        )}

        {isMapActive && (
          <div className="lg:hidden absolute top-3 left-3 z-[600]">
            <button
              type="button"
              onClick={() => setIsMapActive(false)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-card/95 px-3 text-xs font-medium text-foreground shadow-md border border-border active:scale-95 transition-transform cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Lock size={14} className="text-muted-foreground" />
              <span>Done exploring</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
