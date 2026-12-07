'use client';
import { useState, useEffect, useRef } from 'react';
import { Sparkles, ChevronLeft, ChevronRight } from '@/components/icons';
import { ModelEmblem } from '@/components/common/ModelEmblem';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import { Panel } from '@/components/shell/Panel';
import { ChartState } from '@/components/spectrumui/charts/chart-engine';
import { AnimatedTabs } from '@/components/ui/animated-tabs';
import { getModelComparisonData } from '@/lib/api';
import { useMediaQuery, DESKTOP_QUERY } from '@/lib/useMediaQuery';
import type { ModelComparison as ModelComparisonType, Variable } from '@/types';
import { CHART_STYLE, DATA, INK, SURFACE } from '@/lib/palette';

const HORIZONS = [
  { id: '1', label: 'Tomorrow (D+1)', num: 1 },
  { id: '2', label: 'Day After (D+2)', num: 2 },
  { id: '3', label: '3 Days Ahead (D+3)', num: 3 },
] as const;

const VARIABLE_CONFIG: Record<Variable, { label: string; unit: string; color: string }> = {
  rainfall: { label: 'Rainfall', unit: 'mm', color: DATA.rain },
  temperature: { label: 'Temperature', unit: '°C', color: DATA.watch },
  wind: { label: 'Wind', unit: 'km/h', color: DATA.wind },
};

const VARIABLE_TABS: readonly { id: Variable; label: string }[] = [
  { id: 'rainfall', label: 'Rainfall' },
  { id: 'temperature', label: 'Temperature' },
  { id: 'wind', label: 'Wind' },
];

/** Compact axis codes — full names in tooltips and mobile cards */
const SHORT_MODEL: Record<string, string> = {
  'AI Hybrid': 'AI',
  'AI Model': 'AI',
  'ECMWF IFS': 'ECMWF',
  'GFS Seamless': 'GFS',
  'ICON Seamless': 'ICON',
  'GEM Seamless': 'GEM',
  'Ensemble': 'ENS',
  'Blended': 'Blend',
  'Optimized Blend': 'Blend',
};

const MODEL_INFO: Record<string, { label: string; short: string; provider: string; resolution: string }> = {
  'ECMWF IFS': { label: 'ECMWF IFS', short: 'ECMWF', provider: 'European Centre', resolution: '9 km HRES' },
  'GFS Seamless': { label: 'GFS Seamless', short: 'GFS', provider: 'NOAA NCEP', resolution: '13 km FV3' },
  'ICON Seamless': { label: 'ICON Seamless', short: 'ICON', provider: 'DWD Germany', resolution: '13 km Icosahedral' },
  'GEM Seamless': { label: 'GEM Seamless', short: 'GEM', provider: 'Env. Canada', resolution: '15 km Global' },
  'Optimized Blend': { label: 'Optimized Blend', short: 'Blend', provider: 'Prakruti AI Ensemble', resolution: 'Multi-Model Blend' },
  'AI Hybrid': { label: 'AI Hybrid', short: 'AI Blend', provider: 'Prakruti Neural Net', resolution: 'Residual Corrected' },
  'AI Model': { label: 'AI Model', short: 'AI', provider: 'Prakruti Neural Net', resolution: 'Residual Corrected' },
  'Ensemble': { label: 'Ensemble Mean', short: 'ENS', provider: 'Multi-NWP Mean', resolution: 'Consensus' },
};

interface ModelComparisonProps {
  selectedCity?: string | null;
  collapsibleOnPhone?: boolean;
  collapsibleOnTablet?: boolean;
}

export function ModelComparison({ selectedCity = 'Kanpur', collapsibleOnPhone, collapsibleOnTablet }: ModelComparisonProps) {
  const [variable, setVariable] = useState<Variable>('rainfall');
  const [horizon, setHorizon] = useState<string>('1');
  const fetchKey = `${selectedCity || 'Kanpur'}:${horizon}`;
  const [state, setState] = useState<{ key: string; data: ModelComparisonType[] }>({
    key: '',
    data: [],
  });
  const [activeModelIdx, setActiveModelIdx] = useState(0);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const deckRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let mounted = true;
    // The adapter publishes only engine numbers (hybrid + blend); the per-model
    // trajectory strip lives in ModelTrajectories (/api/models/compare).
    getModelComparisonData(selectedCity || 'Kanpur')
      .then((data) => {
        if (mounted) {
          setState({ key: fetchKey, data });
        }
      })
      .catch(() => {
        if (mounted) {
          setState({ key: fetchKey, data: [] });
        }
      });
    return () => {
      mounted = false;
    };
  }, [selectedCity, fetchKey]);

  const isLoading = state.key !== fetchKey;
  const comparison = state.key === fetchKey ? state.data : [];
  const config = VARIABLE_CONFIG[variable];

  const blendRecord = comparison.find(m => m.isBlended) || comparison[comparison.length - 1];

  // The adapter already returns exactly what the engine publishes (hybrid +
  // blend); synthesizing ICON/GEM rows from the blend would fabricate data.
  const normalizedModels: ModelComparisonType[] = comparison;

  const ORDER = ['ECMWF IFS', 'GFS Seamless', 'ICON Seamless', 'GEM Seamless', 'AI Hybrid', 'Optimized Blend', 'Blended'];
  normalizedModels.sort((a, b) => {
    const ai = ORDER.indexOf(a.model);
    const bi = ORDER.indexOf(b.model);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  const blendVal = blendRecord ? blendRecord[variable] : 0;

  const chartData = normalizedModels.map(m => ({
    model: m.model,
    value: m[variable],
    isBlended: m.isBlended,
  }));

  const scrollToModel = (idx: number) => {
    setActiveModelIdx(idx);
    const target = cardRefs.current[idx];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const scrollLeft = el.scrollLeft;
    const card = cardRefs.current[0];
    const cardWidth = card ? card.offsetWidth + 12 : el.clientWidth * 0.82;
    const newIdx = Math.min(normalizedModels.length - 1, Math.max(0, Math.round(scrollLeft / cardWidth)));
    if (newIdx !== activeModelIdx) {
      setActiveModelIdx(newIdx);
    }
  };

  return (
    <Panel
      title="What each model says"
      subtitle="The same forecast, from each model separately. Where they agree, the answer is safe."
      term="models"
      collapsibleOnPhone={collapsibleOnPhone}
      collapsibleOnTablet={collapsibleOnTablet}
      className="flex flex-col justify-between h-full"
      actions={
        <AnimatedTabs
          tabs={VARIABLE_TABS}
          activeTab={variable}
          onChange={setVariable}
          layoutId="model-comparison-var"
          size="sm"
          ariaLabel="Comparison variable"
        />
      }
    >
      <div>
        {/* Forecast Horizon Selector (Tomorrow D+1, Day After D+2, 3 Days Ahead D+3) */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2.5 border-b border-border">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Forecast Horizon:</span>
            <AnimatedTabs
              tabs={HORIZONS}
              activeTab={horizon}
              onChange={(id) => setHorizon(id)}
              layoutId="model-comparison-horizon"
              size="sm"
              ariaLabel="Forecast horizon"
            />
          </div>
          <div className="text-[12px] text-muted-foreground">
            Leading forecast models compared side-by-side
          </div>
        </div>
        {/* Loading and empty states: no fabricated stand-in rows. */}
        {isLoading && <ChartState status="loading" height={180} variant="bars" />}
        {!isLoading && normalizedModels.length === 0 && (
          <ChartState
            status="empty"
            height={180}
            variant="bars"
            empty={{
              title: 'Model comparison unavailable',
              description: 'The forecast engine has not published this cycle.',
            }}
          />
        )}
        {!isLoading && normalizedModels.length > 0 && (
        <>
        {/* Desktop View (>1024px): Multi-Column Comparison Grid & Chart */}
        <div className="hidden lg:block">
          <div className="w-full h-[180px]">
            {isDesktop === true && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CHART_STYLE.gridStroke} />
                  <XAxis dataKey="model" tickFormatter={(v: string) => SHORT_MODEL[v] ?? v} interval={0} tick={{ ...CHART_STYLE.axisTick, fontSize: 11.5 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ ...CHART_STYLE.axisTick, fontSize: 11.5 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: SURFACE.muted, opacity: 0.6 }}
                    contentStyle={CHART_STYLE.tooltip}
                    formatter={(v: unknown) => [`${v} ${config.unit}`, config.label]}
                  />
                  <Bar dataKey="value" radius={[2, 2, 0, 0]}>
                    {chartData.map((d, i) => (
                      <Cell
                        key={i}
                        fill={d.isBlended ? INK.primary : INK.subtle}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Desktop Multi-Column Grid. Auto-fit via .model-chip-grid */}
          <div className="model-chip-grid grid gap-2.5 mt-4 pt-3 border-t border-border">
            {normalizedModels.map((m) => {
              const isBlended = m.isBlended || m.model.toLowerCase().includes('blend');
              const val = m[variable];
              const delta = val - blendVal;
              const info = MODEL_INFO[m.model] || {
                label: m.model,
                short: SHORT_MODEL[m.model] || m.model,
                provider: 'NWP Grid',
                resolution: 'Global',
              };

              return (
                <div
                  key={m.model}
                  className={`p-2.5 rounded-lg border flex flex-col justify-between ${
                    isBlended
                      ? 'bg-action-soft/40 border-action/30'
                      : 'bg-card border-border'
                  }`}
                >
                  <div>
                    <div className="mb-1 text-[12px]">
                      <span className="block font-semibold text-foreground truncate">{info.short}</span>
                      <span className="block text-[11.5px] font-mono text-muted-foreground truncate">{info.resolution}</span>
                    </div>
                    <div className="text-base font-bold font-mono text-foreground">
                      {val.toFixed(1)} <span className="text-[12px] font-normal text-muted-foreground">{config.unit}</span>
                    </div>
                    <div className="mt-1 text-[11.5px] font-mono">
                      {isBlended ? (
                        <span className="text-foreground font-semibold">Consensus Blend</span>
                      ) : (
                        <span className={delta > 0 ? 'text-warning' : delta < 0 ? 'text-data-rain' : 'text-muted-foreground'}>
                          {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)} {config.unit}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-border/60 text-[11.5px] font-mono text-muted-foreground flex justify-between">
                    <span>{m.temperature.toFixed(0)}°C</span>
                    <span>{m.wind.toFixed(0)} km/h</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Legend */}
          <div className="flex items-center gap-4 mt-3 pt-2.5 border-t border-border text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-foreground" />
              <span className="text-foreground font-semibold">AI Consensus Blend</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-neutral-400" />
              <span className="text-muted-foreground">Individual Weather Models</span>
            </div>
          </div>
        </div>

        {/* Mobile & Tablet View (<1024px): Horizontal Snap Deck */}
        <div className="block lg:hidden">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold tracking-[0.01em] text-muted-foreground">
              Model Forecast Spread
            </span>
            <span className="flex items-center gap-0.5 text-[12px] text-muted-foreground select-none">
              <ChevronLeft size={11} /><span>swipe models</span><ChevronRight size={11} />
            </span>
          </div>

          <div
            ref={deckRef}
            onScroll={handleScroll}
            className="carousel-snap-deck gap-3 pb-2 touch-pan-y -mx-4 px-4 sm:-mx-6 sm:px-6"
          >
            {normalizedModels.map((m, idx) => {
              const isBlended = m.isBlended || m.model.toLowerCase().includes('blend');
              const val = m[variable];
              const delta = val - blendVal;
              const info = MODEL_INFO[m.model] || {
                label: m.model,
                short: SHORT_MODEL[m.model] || m.model,
                provider: 'NWP Model',
                resolution: 'Global Grid',
              };

              return (
                <div
                  key={m.model}
                  ref={(el) => { cardRefs.current[idx] = el; }}
                  onClick={() => scrollToModel(idx)}
                  className={`w-[82vw] sm:w-[300px] shrink-0 carousel-snap-item rounded-lg border p-4 flex flex-col justify-between transition-all cursor-pointer ${
                    isBlended
                      ? 'bg-action-soft/35 border-action/30'
                      : 'bg-card border-border'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <ModelEmblem method={m.model} size={22} />
                        <div>
                          <span className="text-xs font-semibold tracking-[0.01em] text-foreground">
                            {info.label}
                          </span>
                          <div className="text-[12px] text-muted-foreground">
                            {info.provider} · {info.resolution}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[11.5px] font-semibold tracking-[0.01em] px-2 py-0.5 rounded-full border ${
                          isBlended
                            ? 'bg-foreground text-background border-foreground'
                            : 'bg-secondary text-muted-foreground border-border'
                        }`}
                      >
                        {isBlended ? 'AI Blend' : 'Single Model'}
                      </span>
                    </div>

                    {/* Primary Metric Readout */}
                    <div className="mt-3 pt-3 border-t border-border">
                      <div className="text-[11.5px] text-muted-foreground mb-0.5">
                        {config.label} ({HORIZONS.find((h) => h.id === horizon)?.label ?? 'Tomorrow (D+1)'})
                      </div>
                      <div className="text-2xl font-bold font-mono text-foreground flex items-baseline gap-1.5">
                        {val.toFixed(1)}
                        <span className="text-sm font-normal text-muted-foreground">{config.unit}</span>
                      </div>
                      <div className="mt-1 text-[12px] font-mono">
                        {isBlended ? (
                          <span className="text-foreground font-semibold inline-flex items-center gap-1.5">
                            <Sparkles size={12} className="text-action shrink-0" />
                            Consensus Anchor
                          </span>
                        ) : (
                          <span className={delta > 0 ? 'text-warning font-medium' : delta < 0 ? 'text-data-rain font-medium' : 'text-muted-foreground'}>
                            {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)} {config.unit} vs Blend
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Atmospheric Metrics Grid */}
                    <div className="grid grid-cols-2 divide-x divide-border mt-3 pt-2.5 border-t border-border text-xs font-mono">
                      <div className="pr-2">
                        <span className="text-[11.5px] text-muted-foreground block">Temperature</span>
                        <span className="font-semibold text-foreground">{m.temperature.toFixed(1)} °C</span>
                      </div>
                      <div className="pl-3">
                        <span className="text-[11.5px] text-muted-foreground block">Wind speed</span>
                        <span className="font-semibold text-foreground">{m.wind.toFixed(1)} km/h</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-2.5 border-t border-border flex items-center justify-between text-[12px]">
                    <span className="text-muted-foreground">Agreement / Confidence</span>
                    <span className={Math.abs(delta) < 5 ? 'text-data-ok-text font-medium font-mono' : 'text-warning font-medium font-mono'}>
                      {Math.abs(delta) < 5 ? 'Strong Agreement' : 'Higher Spread'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Step Chips (Mobile & Tablet <1024px) */}
          <div className="flex items-center justify-center gap-1.5 mt-2 pb-1">
            {normalizedModels.map((m, idx) => (
              <button
                key={m.model}
                type="button"
                onClick={() => scrollToModel(idx)}
                aria-label={`View ${m.model} comparison`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center touch-target"
              >
                <span
                  className={`h-1.5 rounded-xs transition-all duration-150 ${
                    activeModelIdx === idx
                      ? 'w-6 bg-action'
                      : 'w-3 bg-border hover:bg-muted-foreground/50'
                  }`}
                />
              </button>
            ))}
            <span className="ml-1 font-mono text-[12px] tabular-nums text-muted-foreground">
              {activeModelIdx + 1}/{normalizedModels.length}
            </span>
          </div>
        </div>
        </>
        )}
      </div>
    </Panel>
  );
}
