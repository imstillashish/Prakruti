'use client';
import { useMemo } from 'react';
import type { LeaderboardPayload, LeaderboardMeta, ModelCard, BenchmarkCard } from '@/lib/api';
import type { LeaderboardState, LeaderboardMeasure, LeaderboardView } from './types';
import { CATEGORY_VARIABLE, VARIABLE_UNIT } from './types';
import { RankingTable } from './RankingTable';
import { ParetoView } from './ParetoView';
import { PodiumMatrix } from './PodiumMatrix';
import { LoadingState } from '@/components/ui/LoadingState';
import { AnimatedTabs } from '@/components/ui/animated-tabs';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';

interface BenchProps {
  state: LeaderboardState;
  onChange: (patch: Partial<LeaderboardState>) => void;
  payload: LeaderboardPayload | null;
  isLoading: boolean;
  isError: boolean;
  cities: Array<{ city: string }>;
  meta: LeaderboardMeta | null;
  cards?: Record<string, ModelCard> | null;
  benchmarkCard?: BenchmarkCard | null;
}

export function Bench({
  state,
  onChange,
  payload,
  isLoading,
  isError,
  cities,
  meta,
  cards,
  benchmarkCard,
}: BenchProps) {
  const isOverall = state.category === 'overall';
  const activeVariable = isOverall ? 'rainfall' : CATEGORY_VARIABLE[state.category as 'temperature' | 'rainfall' | 'wind'];
  const unit = VARIABLE_UNIT[activeVariable] || '';

  // Published windows from meta or fallback
  const windowTabs = useMemo(() => {
    const publishedWindows = meta?.windows_published || [7, 14, 30];
    return [
      { id: 'full', label: 'Full' },
      ...publishedWindows.map((days) => ({ id: String(days), label: `${days}d` })),
    ];
  }, [meta?.windows_published]);

  // Primary operational thresholds
  const thresholdOptions =
    activeVariable === 'rainfall'
      ? [4, 8]
      : activeVariable === 'temperature'
      ? [33, 37]
      : [24, 32];

  const leadOptions = [1, 2, 3];

  const geoOptions: ComboboxOption[] = useMemo(
    () => [
      { value: 'IN', label: 'All India (National Pool)', group: 'Aggregate' },
      ...cities.map((c) => ({ value: c.city, label: c.city, group: 'Stations' })),
    ],
    [cities]
  );

  const viewTabs: readonly { id: LeaderboardView; label: string }[] = [
    { id: 'ranking', label: 'Ranking' },
    { id: 'pareto', label: 'Pareto' },
  ];

  const measureTabs: readonly { id: LeaderboardMeasure; label: string }[] = [
    { id: 'accuracy', label: 'Accuracy' },
    { id: 'extreme', label: 'Extremes' },
    { id: 'lead', label: 'Lead time' },
  ];

  return (
    <div id="leaderboard-bench" className="space-y-4 sm:space-y-5">
      {/* Bench Controls Strip */}
      <div className="rounded-lg border border-border bg-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left Controls: Geography & Window */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Geography Combobox */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                Scope
              </span>
              <Combobox
                options={geoOptions}
                value={state.geo}
                onValueChange={(geo) => onChange({ geo })}
                label="Scope"
                placeholder="Select scope"
                searchPlaceholder="Filter 45 stations..."
                triggerClassName="w-56 font-mono text-xs"
              />
            </div>

            {/* Window Tabs (Disabled in Pareto view) */}
            <div className="flex items-center gap-2 sm:border-l sm:border-border sm:pl-3">
              <span className="text-xs font-medium text-muted-foreground hidden sm:inline">
                Window
              </span>
              {state.view === 'pareto' ? (
                <span className="text-xs font-mono text-muted-foreground px-2.5 py-1.5 rounded-md bg-muted border border-border">
                  Full window
                </span>
              ) : (
                <AnimatedTabs
                  tabs={windowTabs}
                  activeTab={String(state.window)}
                  onChange={(id) => onChange({ window: id === 'full' ? 'full' : Number(id) })}
                  layoutId="bench-window"
                  size="sm"
                  ariaLabel="Evaluation window"
                />
              )}
            </div>
          </div>

          {/* Right Controls: View Switch & Measure Switch (Variable category only) */}
          {!isOverall && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground hidden sm:inline">
                  View
                </span>
                <AnimatedTabs
                  tabs={viewTabs}
                  activeTab={state.view}
                  onChange={(view) => onChange({ view })}
                  layoutId="bench-view"
                  size="sm"
                  ariaLabel="Scorecard view"
                />
              </div>

              {state.view === 'ranking' && (
                <div className="flex items-center gap-2 sm:border-l sm:border-border sm:pl-3">
                  <span className="text-xs font-medium text-muted-foreground hidden sm:inline">
                    Measure
                  </span>
                  <AnimatedTabs
                    tabs={measureTabs}
                    activeTab={state.measure}
                    onChange={(measure) => onChange({ measure })}
                    layoutId="bench-measure"
                    size="sm"
                    ariaLabel="Score measure"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Secondary Context Row: Threshold / Lead Days Chips */}
        {!isOverall && state.view === 'ranking' && (state.measure === 'extreme' || state.measure === 'lead') && (
          <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-border text-xs font-mono">
            <span className="text-muted-foreground font-sans">
              {state.measure === 'extreme' ? 'Operational threshold:' : 'Forecast lead time:'}
            </span>
            {state.measure === 'extreme' &&
              thresholdOptions.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onChange({ threshold: t })}
                  className={`min-h-[44px] pointer-fine:min-h-[32px] px-3 rounded-md border transition-colors cursor-pointer touch-manipulation ${
                    state.threshold === t
                      ? 'border-action/30 bg-action-soft text-action-hover font-semibold'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  }`}
                >
                  ≥ {t} {unit}
                </button>
              ))}

            {state.measure === 'lead' &&
              leadOptions.map((ld) => (
                <button
                  key={ld}
                  type="button"
                  onClick={() => onChange({ lead: ld })}
                  className={`min-h-[44px] pointer-fine:min-h-[32px] px-3 rounded-md border transition-colors cursor-pointer touch-manipulation ${
                    state.lead === ld
                      ? 'border-action/30 bg-action-soft text-action-hover font-semibold'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Day {ld} (D+{ld})
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Main Bench View Rendering */}
      {isOverall ? (
        <PodiumMatrix onSelectCategory={(cat) => onChange({ category: cat })} cards={cards} />
      ) : isLoading ? (
        <LoadingState label="Loading scorecard" rows={4} className="min-h-[180px]" />
      ) : isError ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Leaderboard unavailable. Run <span className="font-mono">ai/benchmark.py</span> to publish <span className="font-mono">outputs/leaderboard.csv</span>.
        </div>
      ) : state.view === 'pareto' ? (
        <ParetoView
          points={payload?.pareto || []}
          threshold={state.threshold}
          unit={unit}
        />
      ) : (
        <RankingTable
          rows={payload?.rows || []}
          measure={state.measure}
          unit={unit}
          geo={state.geo}
          variable={activeVariable}
          windowDays={state.window}
          threshold={state.threshold}
          leadDays={state.lead}
          cards={cards}
          benchmarkCard={benchmarkCard}
        />
      )}
    </div>
  );
}
