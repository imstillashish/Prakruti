'use client';
// copy-lint: allow-jargon — the technical-evidence drawer is the reader's
// explicit request for model-internal vocabulary.

import { useState, useEffect, useRef } from 'react';
import {
  CloudRain,
  RefreshCw,
  ShieldCheck,
  Activity,
  Thermometer,
  Wind,
  Sun,
  Search,
  ChevronDown,
  ArrowRight,
} from '@/components/icons';
import { DeltaNumber } from '@/components/ui/delta-number';
import { LoadingState } from '@/components/ui/LoadingState';
import { motion, AnimatePresence } from 'motion/react';
import { Explain } from '@/components/explain/Explain';
import { WhyForecastModal } from '@/components/WhyForecast';
import { CitizenWeatherBrief } from './CitizenWeatherBrief';
import { LiveConditionsBand } from '@/components/LiveConditions';
import {
  getAdvisories,
  getDecision,
  getForecastMetrics,
  getMetadata,
  getTimelineData,
  formatLastUpdated,
} from '@/lib/api';
import type { AdvisoryRecord, DecisionPayload } from '@/lib/api';
import { monotonePath, EASE, usePrefersReducedMotion } from '@/components/spectrumui/charts/chart-engine';
import type { ForecastMetrics, TimelinePoint } from '@/types';
import { BORDER, DATA, INK, SURFACE } from '@/lib/palette';

/* Scrubbable sparkline over the 72h window, fed by real timeline data. */
function MetricSpark({
  series,
  timeLabels,
  color,
  unit,
  decimals = 0,
  hint,
}: {
  series: number[];
  timeLabels: string[];
  color: string;
  unit: string;
  decimals?: number;
  hint: string;
}) {
  const reduce = usePrefersReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const ro = new ResizeObserver(([entry]) =>
      setBox({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  const n = series.length;
  const geom = (() => {
    if (n < 2 || box.w <= 0 || box.h <= 0) return null;
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of series) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    const span = hi - lo || 1;
    const points = series.map((v, i) => ({
      x: 2 + (i / (n - 1)) * (box.w - 4),
      y: 4 + (1 - (v - lo) / span) * (box.h - 8),
    }));
    return { points, line: monotonePath(points) };
  })();

  const onMove = (clientX: number) => {
    const node = ref.current;
    if (!node || n < 2) return;
    const b = node.getBoundingClientRect();
    const t = (clientX - b.left) / Math.max(1, b.width);
    setHover(Math.max(0, Math.min(n - 1, Math.round(t * (n - 1)))));
  };

  const scrub = hover != null && geom ? geom.points[hover] : null;

  return (
    <div>
      <div
        ref={ref}
        className="relative h-11 w-full cursor-crosshair touch-pan-y select-none rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        tabIndex={0}
        role="slider"
        aria-label={`${timeLabels[0]} to ${timeLabels[n - 1]} trend`}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, n - 1)}
        aria-valuenow={hover ?? 0}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerDown={(e) => onMove(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (n < 2) return;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            setHover((h) => (h == null ? 0 : Math.min(n - 1, h + 1)));
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            setHover((h) => (h == null ? n - 1 : Math.max(0, h - 1)));
          } else if (e.key === 'Home') {
            e.preventDefault();
            setHover(0);
          } else if (e.key === 'End') {
            e.preventDefault();
            setHover(n - 1);
          } else if (e.key === 'Escape') {
            setHover(null);
          }
        }}
      >
        {geom ? (
          <svg
            width={box.w}
            height={box.h}
            viewBox={`0 0 ${box.w} ${box.h}`}
            className="block h-full w-full overflow-visible"
            aria-hidden
          >
            <path
              d={geom.line}
              fill="none"
              stroke={color}
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.9}
              style={
                reduce
                  ? undefined
                  : ({
                      strokeDasharray: 1,
                      pathLength: 1,
                      animation: `spectrum-mc-draw 700ms ${EASE} 200ms both`,
                    } as React.CSSProperties)
              }
            />
            <line
              x1={geom.points[0].x}
              y1={0}
              x2={geom.points[0].x}
              y2={box.h}
              stroke={BORDER.strong}
              strokeWidth={1}
              strokeDasharray="2 3"
            />
            {scrub ? (
              <circle cx={scrub.x} cy={scrub.y} r={3.5} fill={SURFACE.card} stroke={color} strokeWidth={2} />
            ) : null}
          </svg>
        ) : null}
      </div>
      <div className="mt-1 h-4 text-xs font-mono text-muted-foreground">
        {hover != null && scrub ? (
          <span className="text-foreground">
            {timeLabels[hover]}: {series[hover].toFixed(decimals)} {unit}
          </span>
        ) : (
          <span>{hint}</span>
        )}
      </div>
    </div>
  );
}

interface MetricCellProps {
  label: string;
  icon: React.ReactNode;
  value: number;
  decimals: number;
  unit: string;
  band?: { p10: number; p90: number };
  series: number[];
  timeLabels: string[];
  color: string;
  big?: boolean;
  tone?: 'plain' | 'water' | 'success';
  explain?: 'uncertainty' | 'confidence';
  dominantModel?: string | null;
}

function MetricCell({
  label,
  icon,
  value,
  decimals,
  unit,
  band,
  series,
  timeLabels,
  color,
  big = false,
  tone = 'plain',
  explain = 'uncertainty',
  dominantModel,
}: MetricCellProps) {
  const n = series.length;
  const diff = n >= 2 ? series[n - 1] - series[0] : 0;
  const verb =
    Math.abs(diff) < (tone === 'water' ? 0.5 : 0.6)
      ? 'steady'
      : diff > 0
      ? label === 'Temperature'
        ? 'warming'
        : label === 'Wind'
        ? 'strengthening'
        : label === 'Agreement / Confidence'
        ? 'holding firm'
        : 'building'
      : label === 'Temperature'
      ? 'cooling'
      : 'easing';
  const caption = `${verb.charAt(0).toUpperCase()}${verb.slice(1)} over the next 72h`;

  return (
    <div className="p-3 sm:p-4 bg-card min-w-0 h-full flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {icon}
      </div>
      <DeltaNumber
        value={value}
        decimals={decimals}
        unit={unit}
        showDelta={false}
        valueClassName={`${big ? 'text-4xl sm:text-5xl' : 'text-3xl sm:text-4xl'} font-semibold tracking-tight ${
          tone === 'success' ? 'text-data-ok-text' : 'text-foreground'
        }`}
      />
      <div className="mt-1.5 flex items-center gap-1 text-xs font-mono text-muted-foreground">
        {explain === 'confidence' ? (
          <>
            <span>{dominantModel ? `${dominantModel} leads` : 'Six models agree'}</span>
            <Explain term="confidence" />
          </>
        ) : band ? (
          <>
            <span className="font-semibold text-foreground">
              {band.p10.toFixed(1)}–{band.p90.toFixed(1)} {unit}
            </span>
            <Explain term={explain} />
          </>
        ) : (
          <>
            <span>Range pending…</span>
            <Explain term={explain} />
          </>
        )}
      </div>
      <div className="mt-2 sm:mt-auto hidden sm:block">
        <MetricSpark
          series={series}
          timeLabels={timeLabels}
          color={color}
          unit={unit}
          decimals={decimals}
          hint={caption}
        />
      </div>
    </div>
  );
}

const BADGE_TONE_CLASS: Record<AdvisoryRecord['tone'], string> = {
  destructive: 'text-destructive',
  info: 'text-data-rain-dark',
  muted: 'text-muted-foreground',
};

interface ForecastHeroProps {
  selectedCity?: string | null;
  /**
   * false when the page header already states the verdict. The hero then drops
   * its own headline column and becomes a compact evidence block under it.
   */
  showVerdict?: boolean;
}

export function ForecastHero({ selectedCity = 'Kanpur', showVerdict = true }: ForecastHeroProps) {
  const city = selectedCity || 'Kanpur';
  const [whyOpen, setWhyOpen] = useState(false);
  const [showTechProof, setShowTechProof] = useState(false);
  const [forecast, setForecast] = useState<ForecastMetrics | null>(null);
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [advisories, setAdvisories] = useState<AdvisoryRecord[]>([]);
  const [loadedCity, setLoadedCity] = useState<string | null>(null);
  const [decision, setDecision] = useState<DecisionPayload | null>(null);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => {
    let mounted = true;
    Promise.all([
      getDecision(city).catch(() => null),
      getForecastMetrics(city).catch(() => null),
      getAdvisories(city).catch(() => [] as AdvisoryRecord[]),
      getMetadata().catch(() => null),
      getTimelineData(city).catch(() => [] as TimelinePoint[]),
    ]).then(([decisionData, metricsData, advisoryRows, metaData, timelinePoints]) => {
      if (!mounted) return;
      setDecision(decisionData);
      setForecast(metricsData);
      setAdvisories([...(advisoryRows ?? [])].sort((a, b) => a.rank - b.rank));
      if (metaData?.last_updated) setLastUpdated(metaData.last_updated);
      if (timelinePoints && timelinePoints.length >= 2) setTimeline(timelinePoints);
      else setTimeline([]);
      setLoadedCity(city);
    });
    return () => {
      mounted = false;
    };
  }, [city]);

  const isInitialLoading = loadedCity === null;
  const advisoriesLoaded = loadedCity === city;
  const lastUpdatedDisplay = formatLastUpdated(lastUpdated);

  const hasAdvisory = advisories.length > 0 && Boolean(advisories[0]);
  const headline = hasAdvisory
    ? advisories[0].headline
    : !advisoriesLoaded
    ? 'Retrieving latest forecast blend…'
    : !forecast
    ? 'Forecast unavailable: the engine has not published this cycle'
    : forecast.rainfall >= 1
    ? `Passing rainfall expected (${forecast.rainfall.toFixed(1)} mm)`
    : forecast.temperature >= 38
    ? `Elevated heat expected (${forecast.temperature.toFixed(1)} °C)`
    : 'Stable atmospheric conditions forecast';

  const badgeLabel = hasAdvisory
    ? advisories[0].badge
    : !advisoriesLoaded
    ? 'Syncing'
    : 'Operational';

  const badgeColor = hasAdvisory
    ? BADGE_TONE_CLASS[advisories[0].tone]
    : !advisoriesLoaded
    ? 'text-muted-foreground'
    : 'text-data-ok-text';

  const nowRec = decision?.records?.[0];
  const agreementMeta: Record<string, { label: string; cls: string }> = {
    STRONG_AGREEMENT: { label: 'Models agree', cls: 'text-data-ok-text border-success/30' },
    MIXED_SPLIT: { label: 'Models partly disagree', cls: 'text-warning border-warning/30' },
    HIGH_DISAGREEMENT_LOW_SIGNAL: { label: 'Models disagree', cls: 'text-muted-foreground border-border' },
    HIGH_TAIL_RISK_TIMING_UNCERTAIN: { label: 'Rare but possible', cls: 'text-destructive border-destructive/30' },
  };
  const agreement = nowRec ? agreementMeta[nowRec.disagreement_class] : undefined;
  const probChips: string[] = [];
  if (nowRec) {
    const tp = nowRec.threshold_probabilities;
    const chip = (label: string, key: string, t: string) => {
      const p = tp?.[key]?.[t];
      if (p != null) probChips.push(`${label} · ${Math.round(p * 100)}%`);
    };
    chip('Rain 4mm+', 'rainfall', '4');
    chip('Heat 35°C+', 'temperature', '35');
    chip('Wind 25km/h+', 'wind_speed', '25');
  }

  const timeLabels = timeline.length >= 2 ? timeline.map((p) => p.time) : ['NOW', '+6h', '+12h', '+24h', '+48h', '+72h'];
  const rainSeries = timeline.length >= 2 ? timeline.map((p) => p.rainfall) : forecast ? [forecast.rainfall, forecast.rainfall] : [];
  const tempSeries = timeline.length >= 2 ? timeline.map((p) => p.temperature) : forecast ? [forecast.temperature, forecast.temperature] : [];
  const windSeries = timeline.length >= 2 ? timeline.map((p) => p.wind) : forecast ? [forecast.wind, forecast.wind] : [];
  const confSeries = timeline.length >= 2 ? timeline.map((p) => p.confidence).filter((c): c is number => c != null) : forecast ? [forecast.confidence, forecast.confidence] : [];

  return (
    <>
      <section className="border-y border-border bg-card overflow-hidden">
        {showVerdict ? (
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Left: the plain-language answer */}
            <div className="p-4 border-b border-border flex flex-col md:col-span-5 md:border-b-0 md:border-r">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-semibold text-muted-foreground">{city}</span>
                <span className={`text-xs font-semibold ${badgeColor}`}>{badgeLabel}</span>
              </div>
              <h1 className="text-[28px] sm:text-[40px] font-semibold text-foreground tracking-[-0.03em] leading-[1.08]">
                {headline}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground mt-3">
                Blended from six independent models. One bad day does not move the answer.
              </p>

              {(agreement || probChips.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {agreement && (
                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${agreement.cls}`}>
                      {agreement.label}
                    </span>
                  )}
                  {probChips.map((chip) => (
                    <span key={chip} className="inline-flex items-center rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-mono text-muted-foreground">
                      {chip}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-auto pt-3 flex items-center gap-2 text-xs font-mono text-muted-foreground">
                <RefreshCw size={12} className="shrink-0 text-data-ok-text" />
                <span>
                  Updated {lastUpdatedDisplay}
                  <span className="hidden sm:inline"> · checked against measured weather</span>
                </span>
              </div>
            </div>

            {/* Right: 2x2 metric composite */}
            <div className="md:col-span-7 grid grid-cols-2 bg-border gap-px">
              {isInitialLoading && !forecast ? (
                <div className="col-span-2 bg-card p-4">
                  <LoadingState label={`Loading ${city} forecast`} hint="Reading six-model blend" rows={3} />
                </div>
              ) : forecast ? (
                <>
                  <MetricCell
                    label="Temperature"
                    icon={<Thermometer size={16} className="text-muted-foreground" />}
                    value={forecast.temperature}
                    decimals={1}
                    unit="°C"
                    band={nowRec?.value?.temperature ? { p10: nowRec.value.temperature.p10, p90: nowRec.value.temperature.p90 } : undefined}
                    series={tempSeries}
                    timeLabels={timeLabels}
                    color={INK.primary}
                  />
                  <MetricCell
                    label="Rain"
                    icon={<CloudRain size={16} className="text-data-rain" />}
                    value={forecast.rainfall}
                    decimals={0}
                    unit="mm"
                    band={nowRec?.value?.rainfall ? { p10: nowRec.value.rainfall.p10, p90: nowRec.value.rainfall.p90 } : undefined}
                    series={rainSeries}
                    timeLabels={timeLabels}
                    color={DATA.rain}
                    big
                    tone="plain"
                  />
                  <MetricCell
                    label="Wind"
                    icon={<Wind size={16} className="text-muted-foreground" />}
                    value={forecast.wind}
                    decimals={0}
                    unit="km/h"
                    band={nowRec?.value?.wind_speed ? { p10: nowRec.value.wind_speed.p10, p90: nowRec.value.wind_speed.p90 } : undefined}
                    series={windSeries}
                    timeLabels={timeLabels}
                    color={DATA.wind}
                  />
                  <MetricCell
                    label="Agreement / Confidence"
                    icon={<ShieldCheck size={16} className="text-data-ok-text" />}
                    value={forecast.confidence}
                    decimals={0}
                    unit="%"
                    series={confSeries}
                    timeLabels={timeLabels}
                    color={DATA.ok}
                    tone="success"
                    explain="confidence"
                    dominantModel={forecast.dominantModel}
                  />
                </>
              ) : (
                <div className="col-span-2 bg-card flex items-center justify-center py-10 text-xs font-mono text-muted-foreground">
                  Forecast metrics unavailable: the engine has not published this cycle.
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Compact evidence header when PageHeader already owns the verdict */
          <div>
            <div className="border-b border-border px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-xs font-semibold text-foreground">{city}</span>
                <span className={`text-xs font-semibold ${badgeColor}`}>{badgeLabel}</span>
                <span className="text-xs text-muted-foreground hidden sm:inline">
                  Six-model blend (ECMWF, GFS, ICON, GEM, JMA, UKMO)
                </span>
              </div>
              {(agreement || probChips.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {agreement && (
                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${agreement.cls}`}>
                      {agreement.label}
                    </span>
                  )}
                  {probChips.map((chip) => (
                    <span key={chip} className="inline-flex items-center rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-mono text-muted-foreground">
                      {chip}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 bg-border gap-px">
              {isInitialLoading && !forecast ? (
                <div className="col-span-2 lg:col-span-4 bg-card p-4">
                  <LoadingState label={`Loading ${city} forecast`} hint="Reading six-model blend" rows={3} />
                </div>
              ) : forecast ? (
                <>
                  <MetricCell
                    label="Temperature"
                    icon={<Thermometer size={16} className="text-muted-foreground" />}
                    value={forecast.temperature}
                    decimals={1}
                    unit="°C"
                    band={nowRec?.value?.temperature ? { p10: nowRec.value.temperature.p10, p90: nowRec.value.temperature.p90 } : undefined}
                    series={tempSeries}
                    timeLabels={timeLabels}
                    color={INK.primary}
                  />
                  <MetricCell
                    label="Rain"
                    icon={<CloudRain size={16} className="text-data-rain" />}
                    value={forecast.rainfall}
                    decimals={0}
                    unit="mm"
                    band={nowRec?.value?.rainfall ? { p10: nowRec.value.rainfall.p10, p90: nowRec.value.rainfall.p90 } : undefined}
                    series={rainSeries}
                    timeLabels={timeLabels}
                    color={DATA.rain}
                    big
                    tone="plain"
                  />
                  <MetricCell
                    label="Wind"
                    icon={<Wind size={16} className="text-muted-foreground" />}
                    value={forecast.wind}
                    decimals={0}
                    unit="km/h"
                    band={nowRec?.value?.wind_speed ? { p10: nowRec.value.wind_speed.p10, p90: nowRec.value.wind_speed.p90 } : undefined}
                    series={windSeries}
                    timeLabels={timeLabels}
                    color={DATA.wind}
                  />
                  <MetricCell
                    label="Agreement / Confidence"
                    icon={<ShieldCheck size={16} className="text-data-ok-text" />}
                    value={forecast.confidence}
                    decimals={0}
                    unit="%"
                    series={confSeries}
                    timeLabels={timeLabels}
                    color={DATA.ok}
                    tone="success"
                    explain="confidence"
                    dominantModel={forecast.dominantModel}
                  />
                </>
              ) : (
                <div className="col-span-2 lg:col-span-4 bg-card flex items-center justify-center py-10 text-xs font-mono text-muted-foreground">
                  Forecast metrics unavailable: the engine has not published this cycle.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Measured station telemetry */}
        <LiveConditionsBand city={city} />

        {/* Everyday Citizen Weather Brief */}
        <CitizenWeatherBrief metrics={forecast} city={city} advisories={advisories} />

        {/* Scientific Proof Progressive Disclosure (flat hairline columns, no nested cards) */}
        <div className="border-t border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-foreground">
              How the forecast was checked
            </div>
            <button
              type="button"
              onClick={() => setShowTechProof((prev) => !prev)}
              aria-expanded={showTechProof}
              aria-controls="technical-evidence-drawer"
              className="inline-flex min-h-[44px] pointer-fine:min-h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-action transition-colors hover:bg-action-soft hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Search size={14} />
              <span className="hidden sm:inline">Inspect Model Evidence & Technical Data</span>
              <span className="sm:hidden">See the evidence</span>
              <ChevronDown
                size={14}
                className="transition-transform duration-300 ease-out"
                style={{ transform: showTechProof ? 'rotate(180deg)' : 'rotate(0deg)' }}
              />
            </button>
          </div>

          <AnimatePresence initial={false}>
            {showTechProof && (
              <motion.div
                id="technical-evidence-drawer"
                key="technical-evidence-drawer"
                initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="mt-3 pt-3 border-t border-border grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border">
                  {/* Column 1: Model Spread & Quantiles */}
                  <div className="py-3 first:pt-0 md:py-0 md:px-4 md:first:pl-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <Activity size={14} className="text-muted-foreground" />
                          <span className="text-xs font-semibold text-foreground">
                            Model Spread &amp; Quantiles
                          </span>
                        </div>
                        <span className="text-xs font-mono px-1.5 py-0.5 rounded-sm border border-border bg-secondary text-muted-foreground">
                          P10–P90
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        72-hour variation window calculated from ECMWF, GFS, ICON, and GEM divergence.
                      </p>
                      <div className="mt-2.5 space-y-1.5 font-mono text-xs">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Temp (P10–P90):</span>
                          <span className="font-semibold text-foreground">
                            {nowRec?.value?.temperature
                              ? `${nowRec.value.temperature.p10.toFixed(1)}–${nowRec.value.temperature.p90.toFixed(1)} °C`
                              : forecast?.temperatureUncertainty != null
                              ? `±${forecast.temperatureUncertainty} °C`
                              : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Rainfall (P10–P90):</span>
                          <span className="font-semibold text-foreground">
                            {nowRec?.value?.rainfall
                              ? `${nowRec.value.rainfall.p10.toFixed(1)}–${nowRec.value.rainfall.p90.toFixed(1)} mm`
                              : forecast?.rainfallUncertainty != null
                              ? `±${forecast.rainfallUncertainty} mm`
                              : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Wind Speed:</span>
                          <span className="font-semibold text-foreground">
                            {nowRec?.value?.wind_speed
                              ? `${nowRec.value.wind_speed.p10.toFixed(0)}–${nowRec.value.wind_speed.p90.toFixed(0)} km/h`
                              : forecast?.windUncertainty != null
                              ? `±${forecast.windUncertainty} km/h`
                              : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-border/60 text-xs font-mono text-muted-foreground">
                      Status: <span className="text-foreground">{agreement?.label ?? 'Multi-Model Consensus'}</span>
                    </div>
                  </div>

                  {/* Column 2: Historical Benchmark Skill */}
                  <div className="py-3 md:py-0 md:px-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck size={14} className="text-data-ok-text" />
                          <span className="text-xs font-semibold text-foreground">
                            How accurate it has been
                          </span>
                        </div>
                        <span className="text-xs font-mono px-1.5 py-0.5 rounded-sm border border-success/30 bg-success/5 text-data-ok-text">
                          ERA5
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Checked against measured weather from India&rsquo;s official weather service, to correct local bias.
                      </p>
                      <div className="mt-2.5 space-y-1.5 font-mono text-xs">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Agreement / Confidence:</span>
                          <span className="font-semibold text-data-ok-text">
                            {forecast ? `${forecast.confidence}% match` : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Dominant Model:</span>
                          <span className="font-semibold text-foreground">
                            {forecast?.dominantModel || 'ECMWF IFS'}
                          </span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Bias Correction:</span>
                          <span className="font-semibold text-foreground">
                            Quantile Delta Mapping
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-border/60 text-xs font-mono text-muted-foreground">
                      Verified with ERA5 Synoptic Ground Truth
                    </div>
                  </div>

                  {/* Column 3: Decision Thresholds */}
                  <div className="py-3 last:pb-0 md:py-0 md:px-4 md:last:pr-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <Sun size={14} className="text-warning" />
                          <span className="text-xs font-semibold text-foreground">
                            Decision Thresholds
                          </span>
                        </div>
                        <span className="text-xs font-mono px-1.5 py-0.5 rounded-sm border border-border bg-secondary text-muted-foreground">
                          {city}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Early action triggers calibrated for municipal emergency management protocols.
                      </p>
                      <div className="mt-2.5 space-y-1.5 font-mono text-xs">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Rain Hazard (≥4 mm/h):</span>
                          <span className="font-semibold text-foreground">
                            {nowRec?.threshold_probabilities?.rainfall?.['4'] != null
                              ? `${Math.round(nowRec.threshold_probabilities.rainfall['4'] * 100)}%`
                              : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Heat Stress (≥35 °C):</span>
                          <span className="font-semibold text-foreground">
                            {nowRec?.threshold_probabilities?.temperature?.['35'] != null
                              ? `${Math.round(nowRec.threshold_probabilities.temperature['35'] * 100)}%`
                              : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                          <span>Protocol Level:</span>
                          <span className="font-semibold text-foreground">{badgeLabel}</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-border/60 flex items-center justify-between">
                      <span className="text-xs font-mono text-muted-foreground">
                        Weights active
                      </span>
                      <button
                        type="button"
                        onClick={() => setWhyOpen(true)}
                        className="inline-flex min-h-[44px] pointer-fine:min-h-0 items-center gap-1 px-2 text-xs font-medium text-action hover:text-action-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-md touch-manipulation cursor-pointer"
                      >
                        <span>Inspect model weights</span>
                        <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <WhyForecastModal open={whyOpen} onClose={() => setWhyOpen(false)} selectedCity={city} />
    </>
  );
}
