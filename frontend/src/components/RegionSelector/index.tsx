'use client';

import { useState, useEffect, useMemo } from 'react';
import { MapPin } from '@/components/icons';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { getCityForecastsData } from '@/lib/api';
import type { CityForecast } from '@/types';

const POPULAR_STATIONS = [
  'Kanpur',
  'Lucknow',
  'Delhi',
  'Mumbai',
  'Bengaluru',
  'Kolkata',
  'Chennai',
  'Ahmedabad',
  'Hyderabad',
  'Jaipur',
];

interface RegionSelectorProps {
  selectedCity?: string | null;
  onSelectCity?: (city: string) => void;
}

export function RegionSelector({ selectedCity, onSelectCity }: RegionSelectorProps) {
  const [cities, setCities] = useState<CityForecast[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [manualSelection, setManualSelection] = useState<{ state: string; district: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    getCityForecastsData()
      .then((data) => {
        if (mounted) {
          setCities(data);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const matchedCity = useMemo(() => {
    if (!selectedCity || cities.length === 0) return undefined;
    return cities.find((c) => c.city.toLowerCase() === selectedCity.toLowerCase());
  }, [cities, selectedCity]);

  const currentState = matchedCity?.state ?? manualSelection?.state ?? 'Uttar Pradesh';
  const currentDistrict = matchedCity?.city ?? selectedCity ?? manualSelection?.district ?? 'Kanpur';

  const stateOptions = useMemo<ComboboxOption[]>(() => {
    const unique = Array.from(new Set(cities.map((c) => c.state).filter(Boolean)));
    return unique
      .sort((a, b) => a.localeCompare(b))
      .map((s) => ({ value: s, label: s }));
  }, [cities]);

  const districtOptions = useMemo<ComboboxOption[]>(() => {
    return cities
      .filter((c) => c.state.toLowerCase() === currentState.toLowerCase())
      .sort((a, b) => a.city.localeCompare(b.city))
      .map((c) => ({
        value: c.city,
        label: c.city,
        hint: `${Math.round(c.temperature)}°C`,
      }));
  }, [cities, currentState]);

  const handleStateChange = (newState: string) => {
    const available = cities
      .filter((c) => c.state.toLowerCase() === newState.toLowerCase())
      .sort((a, b) => a.city.localeCompare(b.city));
    const nextDistrict = available[0]?.city ?? currentDistrict;
    setManualSelection({ state: newState, district: nextDistrict });
    if (available[0] && onSelectCity) {
      onSelectCity(available[0].city);
    }
  };

  const handleDistrictChange = (newDistrict: string) => {
    const match = cities.find((c) => c.city.toLowerCase() === newDistrict.toLowerCase());
    setManualSelection({
      state: match?.state ?? currentState,
      district: newDistrict,
    });
    if (onSelectCity) {
      onSelectCity(newDistrict);
    }
  };

  const handleQuickStationSelect = (station: string) => {
    const match = cities.find((c) => c.city.toLowerCase() === station.toLowerCase());
    setManualSelection({
      state: match?.state ?? currentState,
      district: match?.city ?? station,
    });
    if (onSelectCity) {
      onSelectCity(station);
    }
  };

  return (
    <div className="mb-6 space-y-2.5">
      {/* Quick Mobile Station Ribbon (<640px) */}
      <div className="block sm:hidden">
        <div className="flex items-center justify-between mb-1.5 px-0.5">
          <span className="text-xs font-mono text-muted-foreground">
            Quick stations
          </span>
          <span className="text-xs text-muted-foreground font-mono">Swipe &rarr;</span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 scrollbar-none snap-x snap-mandatory touch-pan-x -mx-1 px-1">
          {POPULAR_STATIONS.map((station) => {
            const isSelected = currentDistrict.toLowerCase() === station.toLowerCase();
            return (
              <button
                key={station}
                type="button"
                onClick={() => handleQuickStationSelect(station)}
                aria-pressed={isSelected}
                className={`snap-start shrink-0 min-h-[44px] px-3.5 py-2 rounded-md text-xs font-mono transition-all flex items-center justify-center active:scale-95 touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  isSelected
                    ? 'gradient-on-active font-semibold border border-action/20'
                    : 'bg-card text-foreground border border-border hover:bg-secondary'
                }`}
              >
                {station}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Geographic Selectors Bar */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-card px-4 py-2.5">
        <span className="inline-flex min-h-[36px] items-center rounded-md bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground border border-border">
          <MapPin size={13} className="mr-1.5 text-action" />
          India
        </span>

        <Combobox
          options={stateOptions}
          value={currentState}
          onValueChange={handleStateChange}
          label="Select state"
          placeholder={isLoading ? 'Loading states…' : 'Select state'}
          searchPlaceholder="Search state..."
          emptyMessage="No matching state."
          disabled={isLoading && stateOptions.length === 0}
          triggerClassName="sm:w-[220px]"
        />

        <Combobox
          options={districtOptions}
          value={currentDistrict}
          onValueChange={handleDistrictChange}
          label="Select station"
          placeholder={isLoading ? 'Loading stations…' : 'Select station'}
          searchPlaceholder="Search station..."
          emptyMessage="No matching station."
          disabled={isLoading && districtOptions.length === 0}
          triggerClassName="sm:w-[210px]"
        />

        <span className="ml-auto hidden md:flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
          {currentDistrict}
          <span className="text-border">·</span>
          {currentState}
        </span>
      </div>
    </div>
  );
}
