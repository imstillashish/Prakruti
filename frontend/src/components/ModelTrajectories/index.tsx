'use client';
import { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from '@/components/icons';
import {
  ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { Panel } from '@/components/shell/Panel';
import { ChartState } from '@/components/spectrumui/charts/chart-engine';
import { AnimatedTabs } from '@/components/ui/animated-tabs';
import { getModelCompare } from '@/lib/api';
import { useMediaQuery, DESKTOP_QUERY } from '@/lib/useMediaQuery';
import type { ModelComparePayload, ModelCompareSeries } from '@/lib/api';
import { CHART_STYLE, INK, SURFACE } from '@/lib/palette';

type VarKey = 'temperature' | 'rainfall' | 'wind_speed';

const VAR_LABEL: Record<VarKey, { label: string; unit: string }> = {
  temperature: { label: 'Temperature', unit: '°C' },
  rainfall: { label: 'Rainfall', unit: 'mm/h' },
  wind_speed: { label: 'Wind', unit: 'km/h' },
};

const VAR_TABS: readonly { id: VarKey; label: string }[] = [
  { id: 'temperature', label: 'Temperature' },
  { id: 'rainfall', label: 'Rainfall' },
  { id: 'wind_speed', label: 'Wind' },
];

const MODEL_ORDER = ['ecmwf', 'gfs', 'icon', 'gem', 'jma', 'ukmo'];
const MODEL_DISPLAY: Record<string, string> = {
  ecmwf: 'ECMWF', gfs: 'GFS', icon: 'ICON', gem: 'GEM',
  jma: 'JMA', ukmo: 'UKMO',
};

const CLUSTER_BADGE: Record<string, string> = {
  TIGHT: 'text-data-ok-text border-success/30 bg-success/5',
  MIXED: 'text-warning border-warning/30 bg-warning/5',
  SPLIT: 'text-destructive border-destructive/30 bg-destructive/5',
};

const CLUSTER_LABEL: Record<string, string> = {
  TIGHT: 'Tight',
  MIXED: 'Mixed',
  SPLIT: 'Split',
};

interface TrajectoryRow {
  t: string;
  hour: string;
  band: [number, number] | null;
  blend: number | null;
  p10: number | null;
  p90: number | null;
  [model: string]: string | number | null | [number, number] | undefined;
}

function buildRows(series: ModelCompareSeries): { rows: TrajectoryRow[]; models: string[] } {
  const models = MODEL_ORDER.filter((m) => series.models[m]?.some((v) => v != null));
  const rows: TrajectoryRow[] = series.datetimes.map((dt, i) => {
    const p10 = series.p10[i] ?? null;
    const p90 = series.p90[i] ?? null;
    const row: TrajectoryRow = { t: dt, hour: dt.slice(11, 16), band: null, blend: series.blend_p50[i] ?? null, p10, p90 };
    if (p10 != null && p90 != null) row.band = [p10, p90];
    for (const m of models) row[m] = series.models[m]?.[i] ?? null;
    return row;
  });
  return { rows, models };
}

export function ModelTrajectories({ selectedCity = 'Kanpur' }: { selectedCity?: string }) {
  const [variable, setVariable] = useState<VarKey>('temperature');
  const [state, setState] = useState<{ city: string; data: ModelComparePayload | null }>({
    city: '',
    data: null,
  });
  const [activeLeadIdx, setActiveLeadIdx] = useState(0);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let mounted = true;
    getModelCompare(selectedCity)
      .then((payload) => {
        if (mounted) {
          setState({ city: selectedCity, data: payload });
        }
      })
      .catch(() => {
        if (mounted) {
          setState({ city: selectedCity, data: null });
        }
      });
    return () => { mounted = false; };
  }, [selectedCity]);

  const isLoading = state.city !== selectedCity;
  const data = state.city === selectedCity ? state.data : null;
  const varBlock = data?.variables?.[variable];
  const series = varBlock?.series ?? [];
  const cfg = VAR_LABEL[variable];
  const current = series[activeLeadIdx];

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const card = cardRefs.current[0];
    const width = card ? card.offsetWidth + 12 : el.clientWidth * 0.82;
    const idx = Math.min(series.length - 1, Math.max(0, Math.round(el.scrollLeft / width)));
    if (idx !== activeLeadIdx) setActiveLeadIdx(idx);
  };

  const outlierCount = (s: ModelCompareSeries) =>
    Object.values(s.outliers).reduce((acc, flags) => acc + flags.filter(Boolean).length, 0);

  return (
    <Panel
      title="Model trajectories vs blend"
      subtitle={`Every model's path against the blend and its P10–P90 envelope (${cfg.label.toLowerCase()}, ${selectedCity})`}
      term="models"
      actions={
        <AnimatedTabs
          tabs={VAR_TABS}
          activeTab={variable}
          onChange={setVariable}
          layoutId="model-trajectories-var"
          size="sm"
          ariaLabel="Trajectory variable"
        />
      }
    >
      {isLoading && <ChartState status="loading" height={240} variant="line" />}

      {!isLoading && series.length === 0 && (
        <ChartState
          status="empty"
          height={240}
          variant="line"
          empty={{
            title: 'Trajectory comparison unavailable',
            description: 'The forecast pipeline has not published per-model data for this cycle.',
          }}
        />
      )}

      {!isLoading && current && (() => {
        const { rows, models } = buildRows(current);
        const growth = varBlock?.spread_growth_per_lead;

        return (
          <div>
            {/* Desktop (>1024px): analytical multi-line chart + diagnostics strip */}
            <div className="hidden lg:block">
              <div className="flex items-center gap-3 mb-2 text-[12px] font-mono">
                <span className="text-muted-foreground">Lead day {current.lead_days} · next 24h</span>
                {growth != null && (
                  <span className="text-muted-foreground">
                    spread growth {growth >= 0 ? '+' : ''}{growth.toFixed(2)} {cfg.unit}/lead
                  </span>
                )}
                <span className={`px-2 py-0.5 rounded-full border ${CLUSTER_BADGE[current.cluster_summary] ?? ''}`}>
                  {CLUSTER_LABEL[current.cluster_summary] ?? current.cluster_summary.replace('_', ' ')}
                </span>
                {outlierCount(current) > 0 && (
                  <span className="text-warning">{outlierCount(current)} outlier steps</span>
                )}
              </div>
              <div className="w-full h-[240px]">
                {isDesktop === true && (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CHART_STYLE.gridStroke} />
                      <XAxis dataKey="hour" interval={3} tick={{ ...CHART_STYLE.axisTick, fontSize: 11.5 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ ...CHART_STYLE.axisTick, fontSize: 11.5 }} axisLine={false} tickLine={false} width={44} />
                      <Tooltip
                        contentStyle={CHART_STYLE.tooltip}
                        formatter={(v) => (typeof v === 'number' ? `${v.toFixed(1)} ${cfg.unit}` : String(v))}
                      />
                      <Area dataKey="band" stroke="none" fill={SURFACE.muted} fillOpacity={0.9} />
                      {models.map((m) => (
                        <Line key={m} dataKey={m} stroke={INK.subtle} strokeWidth={1.2} dot={false} name={MODEL_DISPLAY[m] ?? m} />
                      ))}
                      <Line dataKey="blend" stroke={INK.primary} strokeWidth={2.2} dot={false} name="Blend P50" />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="flex items-center gap-4 mt-2 pt-2.5 border-t border-border text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-foreground" />
                  <span className="text-foreground font-semibold">Blend P50</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-1.5 rounded-xs bg-muted border border-border shrink-0" />
                  <span className="text-muted-foreground">P10–P90 envelope</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-4 h-0.5 bg-neutral-400" />
                  <span className="text-muted-foreground">Raw models</span>
                </div>
              </div>
            </div>

            {/* Mobile & tablet (<1024px): swipeable lead-day deck */}
            <div className="block lg:hidden">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-semibold tracking-[0.01em] text-muted-foreground flex items-center gap-1.5">
                  {cfg.label} ·{' '}
                  <span className="flex items-center gap-0.5 font-normal select-none">
                    <ChevronLeft size={11} /><span>swipe lead days</span><ChevronRight size={11} />
                  </span>
                </span>
                <span className="text-[12px] font-mono tabular-nums text-muted-foreground">
                  Day {current.lead_days}/{series.length}
                </span>
              </div>
              <div
                onScroll={handleScroll}
                className="carousel-snap-deck gap-3 pb-2 touch-pan-y -mx-4 px-4 sm:-mx-6 sm:px-6"
              >
                {series.map((s, idx) => {
                  const built = buildRows(s);
                  return (
                    <div
                      key={s.lead_days}
                      ref={(el) => { cardRefs.current[idx] = el; }}
                      className="w-[82vw] sm:w-[340px] shrink-0 carousel-snap-item rounded-lg border bg-card border-border p-4"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-mono font-semibold text-foreground">Day {s.lead_days}</span>
                        <span className={`text-[12px] font-medium px-2 py-0.5 rounded-full border ${CLUSTER_BADGE[s.cluster_summary] ?? ''}`}>
                          {CLUSTER_LABEL[s.cluster_summary] ?? s.cluster_summary.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="h-[88px]">
                        {isDesktop === false && (
                          <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={built.rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                              <Area dataKey="band" stroke="none" fill={SURFACE.muted} fillOpacity={0.9} />
                              {built.models.map((m) => (
                                <Line key={m} dataKey={m} stroke={INK.subtle} strokeWidth={1} dot={false} />
                              ))}
                              <Line dataKey="blend" stroke={INK.primary} strokeWidth={2} dot={false} />
                            </ComposedChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                      <div className="mt-3 divide-y divide-border border-t border-border text-xs font-mono">
                        {built.models.map((m) => {
                          const flags = s.outliers[m] ?? [];
                          const flagged = flags.filter(Boolean).length;
                          return (
                            <div key={m} className="flex items-center justify-between py-1.5">
                              <span className="text-muted-foreground">{MODEL_DISPLAY[m] ?? m}</span>
                              <span className="flex items-center gap-2">
                                {flagged > 0 && <span className="text-[11.5px] text-warning">{flagged} outlier</span>}
                                <span className="text-foreground font-semibold">
                                  {(s.models[m]?.[0] ?? 0).toFixed(1)} {cfg.unit}
                                </span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-center gap-1.5 mt-2 pb-1">
                {series.map((s, idx) => (
                  <button
                    key={s.lead_days}
                    type="button"
                    aria-label={`View lead day ${s.lead_days}`}
                    onClick={() => {
                      setActiveLeadIdx(idx);
                      cardRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
                    }}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center touch-target"
                  >
                    <span
                      className={`h-1.5 rounded-xs transition-all duration-150 ${
                        activeLeadIdx === idx ? 'w-6 bg-action' : 'w-3 bg-border'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-1 font-mono text-[12px] tabular-nums text-muted-foreground">
                  {activeLeadIdx + 1}/{series.length}
                </span>
              </div>
            </div>
          </div>
        );
      })()}
    </Panel>
  );
}
