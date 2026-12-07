'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Thermometer,
  Wind,
} from '@/components/icons';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ReTooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceDot,
} from 'recharts';
import { Panel } from '@/components/shell/Panel';
import { Explain } from '@/components/explain/Explain';
import { AnimatedTabs, type AnimatedTabItem } from '@/components/ui/animated-tabs';
import { TimelineScrubber, type TimelineStop } from '@/components/ui/timeline-scrubber';
import { ChartState, niceTicks } from '@/components/spectrumui/charts/chart-engine';
import { getTimelineData } from '@/lib/api';
import { useLiveConditions, LIVE_POLL_MS } from '@/lib/useLiveConditions';
import { useNow, mmss, istClock } from '@/lib/useNow';
import { CHART_STYLE, DATA, INK, SURFACE } from '@/lib/palette';
import type { TimelinePoint, Variable } from '@/types';

const VARIABLE_CONFIG: Record<
  Variable,
  {
    label: string;
    unit: string;
    color: string;
    key: 'rainfall' | 'temperature' | 'wind';
    bandHigh: 'rainfallP90' | 'temperatureP90' | 'windP90';
    bandLow: 'rainfallP10' | 'temperatureP10' | 'windP10';
    liveKey: 'temperature' | 'precipitation' | 'wind_speed';
  }
> = {
  rainfall: {
    label: 'Rainfall',
    unit: 'mm',
    color: DATA.rain,
    key: 'rainfall',
    bandHigh: 'rainfallP90',
    bandLow: 'rainfallP10',
    liveKey: 'precipitation',
  },
  temperature: {
    label: 'Temperature',
    unit: '°C',
    color: INK.primary,
    key: 'temperature',
    bandHigh: 'temperatureP90',
    bandLow: 'temperatureP10',
    liveKey: 'temperature',
  },
  wind: {
    label: 'Wind',
    unit: 'km/h',
    color: DATA.wind,
    key: 'wind',
    bandHigh: 'windP90',
    bandLow: 'windP10',
    liveKey: 'wind_speed',
  },
};

const VARIABLE_TABS: readonly AnimatedTabItem<Variable>[] = [
  { id: 'rainfall', label: 'Rainfall', icon: <CloudRain size={13} /> },
  { id: 'temperature', label: 'Temp', icon: <Thermometer size={13} /> },
  { id: 'wind', label: 'Wind', icon: <Wind size={13} /> },
];

type ChartDatum = {
  time: string;
  label?: string;
  value: number;
  high?: number;
  low?: number;
  confidence: number | null;
};

const CustomTooltip = ({
  active,
  payload,
  label,
  dataList,
  config,
}: {
  active?: boolean;
  payload?: Array<{ value: number; name: string }>;
  label?: string;
  dataList?: ChartDatum[];
  config: (typeof VARIABLE_CONFIG)[Variable];
}) => {
  if (!active || !payload?.length) return null;
  const list = dataList || [];
  const data = list.find((t) => t.time === label);
  const value = payload.find((p) => p.name === 'value')?.value ?? payload[0]?.value;
  const isNow = label === 'NOW';
  return (
    <div className="min-w-[172px] rounded-md border border-border bg-card p-3 font-mono text-xs shadow-xs">
      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">{label}</span>
        {data?.label && <span>{data.label} IST</span>}
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-base font-bold tabular-nums text-foreground">
          {typeof value === 'number' ? value.toFixed(1) : '—'}
        </span>
        <span className="text-xs text-muted-foreground">{config.unit}</span>
        <span className="ml-1 text-xs text-muted-foreground">{config.label}</span>
      </div>
      {data && data.high != null && data.low != null && (
        <div className="mt-1.5 text-xs text-muted-foreground">
          P10–P90 {data.low.toFixed(1)}–{data.high.toFixed(1)}
        </div>
      )}
      {data && (
        <div className="mt-1 text-xs font-medium text-data-ok-text">
          {data.confidence != null ? `Agreement / Confidence ${data.confidence}%` : 'Agreement / Confidence —'}
        </div>
      )}
      <div className="mt-1.5 border-t border-border pt-1.5 text-xs text-muted-foreground">
        {isNow ? 'Measured at the station now' : 'Blended forecast from this hour'}
      </div>
    </div>
  );
};

function LiveReadout({ receivedAt, isPolling }: { receivedAt: number | null; isPolling: boolean }) {
  const now = useNow(1000);
  const dueIn = receivedAt ? LIVE_POLL_MS - (now - receivedAt) : null;
  return (
    <span className="tabular-nums" suppressHydrationWarning>
      now {istClock(now)} IST
      {isPolling ? ' · reading…' : dueIn != null && dueIn > 0 ? ` · next reading in ${mmss(dueIn)}` : ''}
    </span>
  );
}

interface ForecastTimelineProps {
  selectedCity?: string | null;
  /** Overview hides the D+1–3 deck below lg; Forecast keeps it. */
  phoneCompact?: boolean;
}

export function ForecastTimeline({ selectedCity = 'Kanpur', phoneCompact }: ForecastTimelineProps) {
  const city = selectedCity || 'Kanpur';
  const [variable, setVariable] = useState<Variable>('rainfall');
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [loadedCity, setLoadedCity] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState<string>('NOW');
  const [activeDay, setActiveDay] = useState(0);
  const { live, receivedAt, isPolling } = useLiveConditions(city);
  const deckRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let mounted = true;
    getTimelineData(city)
      .then((data) => {
        if (!mounted) return;
        setTimeline(data ?? []);
        setLoadedCity(city);
      })
      .catch(() => {
        if (!mounted) return;
        setTimeline([]);
        setLoadedCity(city);
      });
    return () => {
      mounted = false;
    };
  }, [city]);

  const isLoading = loadedCity === null && timeline.length === 0;
  const config = VARIABLE_CONFIG[variable];

  const chartData = useMemo<ChartDatum[]>(
    () =>
      timeline.map((t) => ({
        time: t.time,
        label: t.label,
        value: t[config.key],
        high: t[config.bandHigh],
        low: t[config.bandLow],
        confidence: t.confidence,
      })),
    [timeline, config],
  );

  const scrubberStops = useMemo<TimelineStop[]>(
    () =>
      timeline.map((t) => ({
        value: t.time,
        label: t.time,
        sublabel: t.label,
      })),
    [timeline],
  );

  const activeStep = useMemo(() => {
    if (chartData.length === 0) return 'NOW';
    return chartData.some((d) => d.time === selectedStep) ? selectedStep : chartData[0].time;
  }, [chartData, selectedStep]);

  const activePoint = useMemo(
    () => chartData.find((d) => d.time === activeStep) ?? null,
    [chartData, activeStep],
  );

  const measuredNow = config.liveKey && live ? live.current[config.liveKey] : null;
  const nowBlend = typeof chartData[0]?.value === 'number' ? chartData[0].value : null;

  const yValues = chartData
    .flatMap((d) => [d.value, d.high, d.low])
    .filter((n): n is number => typeof n === 'number');
  const allValues = measuredNow != null ? [...yValues, measuredNow] : yValues;
  const lo = allValues.length ? Math.min(...allValues) : 0;
  const hi = allValues.length ? Math.max(...allValues) : 1;
  const span = hi - lo;
  const pad = span > 0 ? span * 0.12 : Math.max(Math.abs(lo) * 0.1, 1);
  const yTicks = niceTicks(lo - pad, hi + pad, 4);
  const yDomain: [number, number] = [
    Math.min(lo - pad, yTicks[0] ?? lo - pad),
    Math.max(hi + pad, yTicks[yTicks.length - 1] ?? hi + pad),
  ];

  // ponytail: derive Day 1, 2, 3 aggregates directly from real 72h sample points (no synthetic fallbacks).
  const d1Points = timeline.slice(0, 4);
  const d2Point = timeline[4] ?? timeline[timeline.length - 1];
  const d3Point = timeline[5] ?? timeline[timeline.length - 1];

  const getRiskTone = (risk: string) => {
    switch (risk) {
      case 'severe':
        return { label: 'Severe Alert', cls: 'text-destructive bg-destructive/10 border-destructive/30' };
      case 'high':
        return { label: 'High Risk', cls: 'text-warning bg-warning/10 border-warning/30' };
      case 'moderate':
        return { label: 'Moderate', cls: 'text-warning bg-warning/10 border-warning/30' };
      default:
        return { label: 'Low Risk', cls: 'text-data-ok-text bg-success/10 border-success/30' };
    }
  };

  const avgConf = (pts: TimelinePoint[]): number | null => {
    const vals = pts.map((p) => p.confidence).filter((c): c is number => c != null);
    return vals.length ? Math.round(vals.reduce((s, c) => s + c, 0) / vals.length) : null;
  };

  const dayCards =
    timeline.length > 0
      ? [
          {
            index: 0,
            lead: 'D+1',
            title: 'Day 1 · Today',
            window: '0–24 Hours Ahead',
            rain: d1Points.length > 0 ? Math.max(...d1Points.map((p) => p.rainfall)) : null,
            temp: d1Points.length > 0 ? Math.max(...d1Points.map((p) => p.temperature)) : null,
            wind: d1Points.length > 0 ? Math.max(...d1Points.map((p) => p.wind)) : null,
            confidence: avgConf(d1Points),
            risk: (d1Points.some((p) => p.risk === 'severe')
              ? 'severe'
              : d1Points.some((p) => p.risk === 'high')
              ? 'high'
              : d1Points.some((p) => p.risk === 'moderate')
              ? 'moderate'
              : 'low') as 'low' | 'moderate' | 'high' | 'severe',
            note: 'The first 24 hours, when afternoon storms peak',
          },
          {
            index: 1,
            lead: 'D+2',
            title: 'Day 2 · Tomorrow',
            window: '24–48 Hours Ahead',
            rain: d2Point?.rainfall ?? null,
            temp: d2Point?.temperature ?? null,
            wind: d2Point?.wind ?? null,
            confidence: d2Point?.confidence ?? null,
            risk: (d2Point?.risk ?? 'low') as 'low' | 'moderate' | 'high' | 'severe',
            note: 'Larger weather systems start to shape the day',
          },
          {
            index: 2,
            lead: 'D+3',
            title: 'Day 3 · Outlook',
            window: '48–72 Hours Ahead',
            rain: d3Point?.rainfall ?? null,
            temp: d3Point?.temperature ?? null,
            wind: d3Point?.wind ?? null,
            confidence: d3Point?.confidence ?? null,
            risk: (d3Point?.risk ?? 'low') as 'low' | 'moderate' | 'high' | 'severe',
            note: 'Extended 72h outlook. The spread widens with lead time.',
          },
        ]
      : [];

  const scrollToDay = (idx: number) => {
    setActiveDay(idx);
    const target = cardRefs.current[idx];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const scrollLeft = el.scrollLeft;
    const card = cardRefs.current[0];
    const cardWidth = card ? card.offsetWidth + 12 : el.clientWidth * 0.88;
    const newIdx = Math.min(2, Math.max(0, Math.round(scrollLeft / Math.max(1, cardWidth))));
    if (newIdx !== activeDay) {
      setActiveDay(newIdx);
    }
  };

  const axisTickStyle = {
    fontSize: 11.5,
    fill: INK.secondary,
    fontFamily: 'JetBrains Mono',
  };

  return (
    <Panel
      title="Next 72 hours"
      subtitle="Each step shows the forecast and the range the models are confident about"
      actions={
        <AnimatedTabs
          tabs={VARIABLE_TABS}
          activeTab={variable}
          onChange={setVariable}
          layoutId="forecast-timeline-variable"
          variant="segment"
          size="sm"
          ariaLabel="Forecast variable"
        />
      }
    >
      <div className="w-full h-[140px] sm:h-[220px]">
        <ChartState
          status={isLoading ? 'loading' : timeline.length === 0 ? 'empty' : 'ready'}
          height={220}
          variant="line"
          empty={{ title: 'Timeline unavailable', description: 'The engine has not published this cycle.' }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 18, right: 14, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="uncertainty-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={config.color} stopOpacity={0.16} />
                  <stop offset="95%" stopColor={config.color} stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="2 4" vertical={false} stroke={CHART_STYLE.gridStroke} />
              <XAxis
                dataKey="time"
                tick={axisTickStyle}
                axisLine={false}
                tickLine={false}
                tickMargin={8}
                padding={{ left: 8, right: 8 }}
              />
              <YAxis
                tick={axisTickStyle}
                axisLine={false}
                tickLine={false}
                width={46}
                domain={yDomain}
                ticks={yTicks}
              />
              <ReTooltip
                cursor={{ stroke: CHART_STYLE.cursorStroke, strokeWidth: 1, strokeDasharray: '2 3' }}
                content={<CustomTooltip dataList={chartData} config={config} />}
              />
              <ReferenceLine x="NOW" stroke={config.color} strokeDasharray="3 3" opacity={0.45} />
              {activeStep !== 'NOW' && (
                <ReferenceLine x={activeStep} stroke={DATA.wind} strokeDasharray="2 2" opacity={0.7} />
              )}
              <Area
                type="monotone"
                dataKey="high"
                stroke={config.color}
                strokeOpacity={0.3}
                strokeWidth={1}
                strokeDasharray="2 3"
                fill="url(#uncertainty-grad)"
                fillOpacity={1}
                isAnimationActive={false}
                connectNulls={false}
              />
              <Area
                type="monotone"
                dataKey="low"
                stroke="none"
                fill={SURFACE.card}
                fillOpacity={1}
                isAnimationActive={false}
                connectNulls={false}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={config.color}
                strokeWidth={2}
                fill="none"
                dot={false}
                activeDot={{ r: 4, stroke: config.color, strokeWidth: 2, fill: SURFACE.card }}
              />
              {activePoint && (
                <ReferenceDot
                  x={activePoint.time}
                  y={activePoint.value}
                  r={4.5}
                  fill={SURFACE.card}
                  stroke={config.color}
                  strokeWidth={2}
                />
              )}
              {measuredNow != null && (
                <ReferenceDot
                  x="NOW"
                  y={measuredNow}
                  r={4.5}
                  fill={config.color}
                  stroke={SURFACE.card}
                  strokeWidth={2}
                  ifOverflow="extendDomain"
                  label={{
                    value: 'measured',
                    position: 'top',
                    fontSize: 11.5,
                    fill: INK.secondary,
                    fontFamily: 'JetBrains Mono',
                  }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </ChartState>
      </div>

      {/* Touch & keyboard scrubbable horizon control (no hover needed) */}
      {scrubberStops.length > 0 && (
        <div className="mt-3 border-t border-border pt-3 space-y-2">
          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs font-mono">
              <div className="flex items-center gap-2 text-foreground">
                <span className="font-semibold">{activePoint.time}</span>
                {activePoint.label && <span className="text-muted-foreground">{activePoint.label} IST</span>}
                <span className="text-border">·</span>
                <span className="font-semibold tabular-nums">
                  {activePoint.value.toFixed(1)} {config.unit}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 text-muted-foreground">
                {activePoint.low != null && activePoint.high != null && (
                  <span>
                    P10–P90 {activePoint.low.toFixed(1)}–{activePoint.high.toFixed(1)} {config.unit}
                  </span>
                )}
                {activePoint.confidence != null && (
                  <span className="text-data-ok-text font-semibold">
                    Agreement / Confidence {activePoint.confidence}%
                  </span>
                )}
              </div>
            </div>
          )}

          <TimelineScrubber
            stops={scrubberStops}
            value={activeStep}
            onChange={(val) => setSelectedStep(val)}
            ariaLabel={`Scrub ${config.label.toLowerCase()} across 72 hour horizon`}
          />
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border pt-2 font-mono text-xs text-muted-foreground">
        <span className="flex flex-wrap items-center gap-x-2">
          <span>
            Range: <span className="sm:hidden">72h</span>
            <span className="hidden sm:inline">Next 72 Hours</span> · unit {config.unit}
          </span>
          <span className="hidden sm:inline">·</span>
          <LiveReadout receivedAt={receivedAt} isPolling={isPolling} />
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {measuredNow != null && live && (
            <span className="inline-flex items-center gap-1.5 text-data-ok-text">
              <Activity size={12} />
              Measured {measuredNow.toFixed(1)} {config.unit} at {live.observed_at_ist ?? '—'} IST
              {live.stale ? ' (last reading)' : ''}
              {nowBlend != null && Math.abs(nowBlend - measuredNow) >= 0.05 && (
                <span className="text-muted-foreground">
                  · blend said {nowBlend.toFixed(1)} ({measuredNow - nowBlend >= 0 ? '+' : ''}
                  {(measuredNow - nowBlend).toFixed(1)})
                </span>
              )}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-primary">
            <span className="sm:hidden">Likely range</span>
            <span className="hidden sm:inline">Likely range, checked against past errors</span>
            <Explain term="confidence" />
          </span>
        </span>
      </div>

      {/* Day-Ahead Horizontal Snap Deck (Mobile/Tablet) & 3-Column Grid (Desktop) */}
      {dayCards.length > 0 && (
        <div className={`mt-3 sm:mt-5 pt-3 sm:pt-4 border-t border-border ${phoneCompact ? 'hidden lg:block' : ''}`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground font-mono">
                Day-Ahead Daily Horizons
              </span>
              <span className="text-xs font-mono text-muted-foreground sm:hidden">(D+1–D+3)</span>
              <span className="hidden sm:inline text-xs font-mono text-muted-foreground">
                (D+1 to D+3)
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground lg:hidden select-none">
              <span className="tabular-nums font-semibold text-foreground">
                {activeDay + 1}/{dayCards.length}
              </span>
              <span className="flex items-center gap-0.5">
                <ChevronLeft size={12} />
                <span>swipe</span>
                <ChevronRight size={12} />
              </span>
            </div>
          </div>

          <div
            ref={deckRef}
            onScroll={handleScroll}
            className="carousel-snap-deck lg:grid lg:grid-cols-3 lg:overflow-visible gap-3 pb-0 sm:pb-2 lg:pb-0 touch-pan-y -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
          >
            {dayCards.map((day, idx) => {
              const risk = getRiskTone(day.risk);
              return (
                <div
                  key={day.lead}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  onClick={() => scrollToDay(idx)}
                  className="w-[82vw] sm:w-[340px] lg:w-auto shrink-0 lg:shrink carousel-snap-item lg:snap-align-none rounded-lg border border-border bg-card p-3.5 sm:p-4 flex flex-col justify-between transition-shadow hover:shadow-xs cursor-pointer lg:cursor-default"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-mono font-semibold text-muted-foreground bg-secondary px-1.5 py-0.5 rounded border border-border">
                        {day.lead}
                      </span>
                      <span className={`shrink-0 whitespace-nowrap text-xs font-semibold px-2 py-0.5 rounded-full border ${risk.cls}`}>
                        {risk.label}
                      </span>
                    </div>

                    <div className="text-sm font-semibold text-foreground mb-1">{day.title}</div>
                    <div className="text-xs font-mono text-muted-foreground mb-3">{day.window}</div>

                    <div className="grid grid-cols-3 gap-2 py-2 px-2.5 rounded-md bg-secondary/50 border border-border mb-3 font-mono text-xs">
                      <div>
                        <div className="text-xs text-muted-foreground">Rain</div>
                        <div className="font-bold text-data-rain tabular-nums">
                          {day.rain != null ? day.rain.toFixed(1) : '—'}{' '}
                          <span className="text-xs font-normal text-muted-foreground">mm</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Temp</div>
                        <div className="font-bold text-foreground tabular-nums">
                          {day.temp != null ? day.temp.toFixed(1) : '—'}{' '}
                          <span className="text-xs font-normal text-muted-foreground">°C</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">Wind</div>
                        <div className="font-bold text-muted-foreground tabular-nums">
                          {day.wind != null ? day.wind.toFixed(0) : '—'}{' '}
                          <span className="text-xs font-normal">km/h</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 mt-auto pt-1">
                    <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
                      <span>Agreement / Confidence</span>
                      <span className="text-foreground font-semibold tabular-nums">
                        {day.confidence != null ? `${day.confidence}%` : '—'}
                      </span>
                    </div>
                    <div className="h-1 w-full bg-secondary rounded-full overflow-hidden">
                      {day.confidence != null && (
                        <div
                          className="h-full bg-foreground rounded-full transition-all duration-300"
                          style={{ width: `${day.confidence}%` }}
                        />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed pt-1 line-clamp-1">
                      {day.note}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}
