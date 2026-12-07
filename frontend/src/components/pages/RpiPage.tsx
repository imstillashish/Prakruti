'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { ShieldCheck, Layers } from '@/components/icons';
import { PageHeader } from '@/components/shell/PageHeader';
import { StationDossier } from '@/components/RPI/StationDossier';
import { getRpiData, getAllRpiData, SERVER_WAKING_UP_MSG } from '@/lib/api';
import { RpiData } from '@/types';
import { INK, SERIES } from '@/lib/palette';
import { LoadingButton } from '@/components/spectrumui/loading-button-dependencies';
import { LoadingState } from '@/components/ui/LoadingState';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';

// Dynamic import with SSR disabled for Leaflet Map
const RealTrustAtlasMap = dynamic(() => import('@/components/RPI/RealTrustAtlasMap'), {
  ssr: false,
  loading: () => (
    <LoadingState
      label="Loading spatial trust atlas"
      hint="Station geometry · per-model skill"
      rows={5}
      className="h-full min-h-[480px]"
    />
  ),
});

interface RpiPageProps {
  selectedCity?: string | null;
  onSelectCity?: (city: string) => void;
}

const MODEL_FILTERS = [
  { id: 'ALL', label: 'All Models', color: INK.primary },
  { id: 'ECMWF', label: 'ECMWF IFS', color: SERIES.ECMWF },
  { id: 'ICON', label: 'ICON Seamless', color: SERIES.ICON },
  { id: 'GFS', label: 'GFS Global', color: SERIES.GFS },
  { id: 'GEM', label: 'GEM Canada', color: SERIES.GEM },
];

export function RpiPage({ selectedCity = 'Kanpur', onSelectCity }: RpiPageProps) {
  // The shell owns the station; reading the prop directly keeps a pick made on
  // the overview map or the phone picker authoritative here too.
  const currentCity = selectedCity || 'Kanpur';
  const [rpiState, setRpiState] = useState<{
    city: string;
    data: RpiData | null;
    error: string | null;
  }>({ city: '', data: null, error: null });
  const [stations, setStations] = useState<RpiData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [activeModelFilter, setActiveModelFilter] = useState<string>('ALL');

  // Load all stations once for spatial markers and leaderboard
  useEffect(() => {
    let mounted = true;
    getAllRpiData()
      .then((data) => {
        if (mounted && data && data.length > 0) {
          setStations(data);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Fetch station RPI data whenever currentCity changes
  useEffect(() => {
    let mounted = true;
    getRpiData(currentCity)
      .then((data) => {
        if (mounted && data) {
          setRpiState({ city: currentCity, data, error: null });
          setIsRefreshing(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          setRpiState({
            city: currentCity,
            data: null,
            error: err?.message || SERVER_WAKING_UP_MSG,
          });
          setIsRefreshing(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [currentCity]);

  const isLoading = rpiState.city !== currentCity;
  const rpiData = rpiState.city === currentCity ? rpiState.data : null;
  const errorMessage = rpiState.city === currentCity ? rpiState.error : null;

  const handleCitySelect = (city: string) => {
    onSelectCity?.(city);
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    getRpiData(currentCity)
      .then((data) => {
        setRpiState({ city: currentCity, data, error: null });
        setIsRefreshing(false);
      })
      .catch((err) => {
        setRpiState((prev) => ({
          city: currentCity,
          data: prev.city === currentCity ? prev.data : null,
          error: err?.message || SERVER_WAKING_UP_MSG,
        }));
        setIsRefreshing(false);
      });
  };

  const stationOptions: ComboboxOption[] = stations.map((st) => ({
    value: st.city,
    label: `${st.city} (${st.state})`,
    hint: `risk ${st.rpiScore}`,
  }));

  return (
    <div className="space-y-4">
      {/* Compact Page Header with Station Quick Switcher & Refresh */}
      <PageHeader
        icon={ShieldCheck}
        title="Risk map"
        answer={
          rpiData
            ? rpiData.dominantModel
              ? `${rpiData.city} is at ${rpiData.priority.toLowerCase()} priority this cycle. ${rpiData.dominantModel} carries the most weight.`
              : `${rpiData.city} is at ${rpiData.priority.toLowerCase()} priority this cycle.`
            : 'Ranked by how many people a hazard would put at risk, not by how dramatic the number looks.'
        }
        sub="Score combines hazard severity with the population exposed to it. Ties break toward the district with the weaker station network."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {stations.length > 0 && (
              <Combobox
                options={stationOptions}
                value={currentCity}
                onValueChange={handleCitySelect}
                label="Select station"
                placeholder="Select station"
                searchPlaceholder="Filter 45 stations..."
                triggerClassName="min-h-[44px] pointer-fine:min-h-[36px] pointer-fine:h-9 w-full sm:w-60 font-mono text-xs"
              />
            )}

            <LoadingButton
              type="button"
              variant="verification"
              size="sm"
              loading={isRefreshing}
              onClick={handleRefresh}
              className="min-h-[44px] lg:min-h-[36px] px-3 text-xs font-mono cursor-pointer touch-manipulation"
              title="Recalculate the risk index for this cycle"
            >
              <span className="font-semibold">
                {isRefreshing ? 'Recalculating…' : 'Refresh Index'}
              </span>
            </LoadingButton>
          </div>
        }
      />

      {errorMessage && !rpiData && !isLoading && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-card px-4 py-3 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-[44px] lg:min-h-[32px] px-3 rounded-md border border-border bg-secondary text-foreground font-medium hover:bg-accent touch-manipulation"
          >
            Retry
          </button>
        </div>
      )}

      {/* Split console on lg+; stacks naturally on phone & tablet (<1024px) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-auto lg:h-[calc(100vh-16rem)] lg:min-h-[560px] lg:max-h-[860px]">
        {/* Left Column (7 cols): Model Filters & Full-Height Leaflet Map */}
        <div className="lg:col-span-7 flex flex-col gap-2 min-h-0 lg:h-full">
          {/* Quick Model Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0">
            <span className="text-[12px] text-muted-foreground mr-1 flex items-center gap-1 shrink-0">
              <Layers size={12} /> Show model
            </span>
            {MODEL_FILTERS.map((mf) => (
              <button
                key={mf.id}
                type="button"
                onClick={() => setActiveModelFilter(mf.id)}
                className={`px-3 min-h-[44px] lg:min-h-[36px] flex items-center rounded-md text-xs font-mono transition-colors cursor-pointer shrink-0 border touch-manipulation ${
                  activeModelFilter === mf.id
                    ? 'bg-action-soft text-action-hover font-semibold border-action/30'
                    : 'bg-card hover:bg-secondary text-muted-foreground border-border'
                }`}
              >
                <span
                  className="inline-block w-2.5 h-1.5 rounded-xs mr-1.5 shrink-0 border border-border/60 shadow-2xs"
                  style={{ backgroundColor: mf.color }}
                />
                {mf.label}
              </button>
            ))}
          </div>

          {/* Interactive Leaflet Map: explicit touch height on <lg, flex-1 on lg+ */}
          <div className="h-[340px] sm:h-[400px] lg:flex-1 lg:h-auto rounded-lg border border-border overflow-hidden relative">
            <RealTrustAtlasMap
              stations={stations.length > 0 ? stations : rpiData ? [rpiData] : []}
              selectedCity={currentCity}
              onSelectCity={handleCitySelect}
              activeModelFilter={activeModelFilter}
              className="w-full h-full border-none rounded-none"
            />
          </div>
        </div>

        {/* Right Column (5 cols): Docked Station Intelligence Dossier */}
        <div className="lg:col-span-5 lg:h-full min-h-0">
          <StationDossier
            rpiData={rpiData}
            stations={stations}
            onSelectCity={handleCitySelect}
            isLoading={isLoading}
          />
        </div>
      </div>
    </div>
  );
}

export default RpiPage;
