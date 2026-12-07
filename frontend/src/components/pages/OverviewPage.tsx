'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CloudRain, Droplets, MapPin, ShieldCheck, Wind } from '@/components/icons';
import { SunGlyph, CloudGlyph, RainGlyph, StormGlyph } from '@/components/icons/weather-glyphs';
import { getForecast, getDecision, getLiveConditions } from '@/lib/api';
import type { ForecastRecord, DecisionPayload, LiveConditions } from '@/lib/api';
import { More } from '@/components/plain/Plain';
import { DeltaNumber } from '@/components/ui/delta-number';
import { LoadingState } from '@/components/ui/LoadingState';
import { WeatherMap } from '@/components/WeatherMap';
import { ForecastTimeline } from '@/components/ForecastTimeline';
import { ModelContribution } from '@/components/ModelContribution';
import { ModelSkillPanel } from '@/components/ModelSkill';
import { DataHealthPanel } from '@/components/DataHealth';
import { ModelComparison } from '@/components/ModelComparison';
import { RegionSelector } from '@/components/RegionSelector';
import type { CityForecast } from '@/types';

interface Day {
  key: string;
  date: string;
  weekday: string;
  dayNumber: string;
  month: string;
  high: number | null;
  low: number | null;
  rainTotal: number | null;
  maxWind: number | null;
  icon: 'clear' | 'cloud' | 'rain' | 'storm';
  hours: ForecastRecord[];
}

const CONDITION_LABEL: Record<Day['icon'], string> = {
  clear: 'Clear sky',
  cloud: 'Partly cloudy',
  rain: 'Rain expected',
  storm: 'Heavy rain',
};

/**
 * Today, in the shape people actually read weather in: one number, one
 * sentence, one action, then strips of detail.
 */
export function OverviewPage({
  selectedCity,
  onSelectCity,
  onNavigate,
}: {
  selectedCity: string | null;
  onSelectCity: (city: CityForecast | string) => void;
  onNavigate: (page: 'forecast' | 'extreme-weather' | 'rpi') => void;
}) {
  const city = selectedCity ?? 'Kanpur';
  const [records, setRecords] = useState<ForecastRecord[]>([]);
  const [live, setLive] = useState<LiveConditions | null>(null);
  const [decision, setDecision] = useState<DecisionPayload | null>(null);
  const [loadedCity, setLoadedCity] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      getForecast(city).catch(() => [] as ForecastRecord[]),
      getDecision(city).catch(() => null),
      getLiveConditions(city).catch(() => null),
    ]).then(([f, d, l]) => {
      if (!alive) return;
      setRecords(f ?? []);
      setDecision(d);
      setLive(l);
      setLoadedCity(city);
    });
    return () => {
      alive = false;
    };
  }, [city]);

  const isInitialLoading = loadedCity === null;
  const isFetchingCity = loadedCity !== city;
  const days = useMemo(() => buildDays(records), [records]);
  const today = days[0];

  const certainty = decision?.records?.[0]?.agreement_score ?? null;

  const nowTemp = live?.current.temperature ?? today?.hours[0]?.blend_temperature ?? null;
  const feelsLike = live?.current.feels_like ?? nowTemp;
  const condition = live?.current.condition ?? (today ? CONDITION_LABEL[today.icon] : '—');
  const humidity = live?.current.humidity ?? null;

  return (
    <div className="space-y-5 sm:space-y-8">
      <section className="grid grid-cols-1 gap-5 border-y border-border py-4 sm:py-6 lg:grid-cols-12 lg:gap-8 lg:py-8">
        {/* ---- The answer -------------------------------------------- */}
        <section className="lg:col-span-5">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <MapPin size={14} className="shrink-0 text-action" />
            <span className="font-semibold text-foreground">{city}</span>
            {live?.observed_at_ist && <span>observed {live.observed_at_ist}</span>}
            {isFetchingCity && !isInitialLoading && (
              <span className="font-mono text-xs text-muted-foreground">Updating…</span>
            )}
          </div>

          {isInitialLoading && nowTemp == null ? (
            <>
              <h1 className="mt-5 text-[76px] font-semibold leading-[0.82] tracking-[-0.05em] text-muted-foreground/35 sm:text-[108px]">
                —
              </h1>
              <div className="mt-5">
                <LoadingState
                  label={`Loading ${city} forecast`}
                  hint="Fetching live observations and blended model cycle"
                  rows={3}
                />
              </div>
            </>
          ) : nowTemp != null ? (
            <>
              <h1 className="mt-4 sm:mt-6 flex items-start gap-4 sm:gap-5">
                <DeltaNumber
                  value={nowTemp}
                  decimals={0}
                  unit="°"
                  showDelta={false}
                  valueClassName="font-sans text-[76px] font-semibold leading-[0.82] tracking-[-0.05em] text-foreground sm:text-[108px]"
                />
                <span className="min-w-0 pt-2">
                  <span className="block text-[22px] font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-[26px]">
                    {condition}
                  </span>
                  {feelsLike != null && Math.abs(feelsLike - nowTemp) >= 1 && (
                    <span className="mt-1 block text-sm text-muted-foreground">
                      Feels like {Math.round(feelsLike)}°
                    </span>
                  )}
                </span>
              </h1>

              <p className="mt-4 sm:mt-6 max-w-[42ch] text-base leading-relaxed text-foreground/85">
                {buildSentence({ city, today, live, decision })}
              </p>
            </>
          ) : (
            <>
              <h1 className="mt-5 text-[76px] font-semibold leading-[0.82] tracking-[-0.05em] text-muted-foreground/35 sm:text-[108px]">
                —
              </h1>
              <p className="mt-5 max-w-[42ch] text-base leading-relaxed text-muted-foreground">
                The engine has not published {city} yet. The numbers arrive on the next six-hourly
                cycle, so nothing here is guessed.
              </p>
            </>
          )}

          <div className="mt-6 sm:mt-8 grid grid-cols-2 gap-x-6 gap-y-4 sm:gap-y-5 border-t border-border pt-4 sm:pt-5 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            <MiniStat
              icon={Droplets}
              label="Humidity"
              value={humidity}
              decimals={0}
              unit={humidity != null ? '%' : undefined}
              note={humidity != null ? humidityNote(humidity) : 'Not observed'}
            />
            <MiniStat
              icon={CloudRain}
              label="Rain, next 24h"
              value={today?.rainTotal ?? null}
              decimals={1}
              unit="mm"
              note={today?.rainTotal != null ? rainNote(today.rainTotal) : 'No forecast'}
            />
            <MiniStat
              icon={Wind}
              label="Wind"
              value={today?.maxWind ?? null}
              decimals={0}
              unit="km/h"
              note={today?.maxWind != null ? windNote(today.maxWind) : 'No forecast'}
            />
            <MiniStat
              icon={ShieldCheck}
              label="Agreement / Confidence"
              value={certainty}
              decimals={0}
              unit={certainty != null ? '%' : undefined}
              note={certaintyNote(certainty)}
            />
          </div>
        </section>

        {/* ---- The map is the evidence, so it leads the right column -- */}
        <section className="lg:col-span-7">
          <Strip
            title="Where the weather is worst"
            action={
              <button
                type="button"
                onClick={() => onNavigate('rpi')}
                className="inline-flex min-h-[44px] pointer-fine:min-h-[28px] items-center gap-1 px-1 text-xs font-medium text-action hover:text-action-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-md touch-manipulation cursor-pointer"
              >
                <span>Risk map</span>
                <ArrowRight size={13} />
              </button>
            }
          >
            <WeatherMap selectedCity={city} onSelectCity={onSelectCity} />
          </Strip>

          {/* Stack strips vertically at full column width so 7 hourly slots never squeeze */}
          <div className="mt-6 space-y-6">
            <Strip
              title="Next 24 hours"
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('forecast')}
                  className="inline-flex min-h-[44px] pointer-fine:min-h-[28px] items-center gap-1 px-1 text-xs font-medium text-action hover:text-action-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-md touch-manipulation cursor-pointer"
                >
                  <span>72h curve</span>
                  <ArrowRight size={13} />
                </button>
              }
            >
              {isInitialLoading && records.length === 0 ? (
                <LoadingState label="Loading 24-hour steps" rows={2} />
              ) : records.length > 0 ? (
                <HourlyStrip hours={records} />
              ) : (
                <EmptyStrip label="No hourly series published for this station yet" />
              )}
            </Strip>

            <Strip title="The next three days">
              {isInitialLoading && days.length === 0 ? (
                <LoadingState label="Loading 3-day outlook" rows={2} />
              ) : days.length > 0 ? (
                <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border">
                  {days.map((d) => (
                    <div key={d.key} className="bg-card px-3 py-3.5 sm:py-4 text-center">
                      <div className="text-sm text-muted-foreground">{d.weekday}</div>
                      <div className="text-xs text-muted-foreground/80">
                        {d.dayNumber} {d.month}
                      </div>
                      <div className="my-2 flex justify-center">
                        <WeatherGlyph condition={d.icon} />
                      </div>
                      <div className="text-xl font-semibold tabular-nums text-foreground">
                        {d.high != null ? `${Math.round(d.high)}°` : '—'}
                      </div>
                      <div className="text-sm tabular-nums text-muted-foreground">
                        {d.low != null ? `${Math.round(d.low)}°` : '—'}
                      </div>
                      {d.rainTotal != null && d.rainTotal >= 0.1 && (
                        <div className="mt-1 text-xs tabular-nums text-data-rain">{d.rainTotal.toFixed(1)} mm</div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyStrip label="No daily forecast published for this station yet" />
              )}
            </Strip>
          </div>
        </section>
      </section>

      {/* ---- The working -------------------------------------------- */}
      <More label="How this was worked out">
        <div className="space-y-5">
          <p className="max-w-[68ch] text-base leading-relaxed text-foreground/80">
            The numbers above come from six independent forecast models. Two run from India&rsquo;s
            weather ministry. Four run from international centres.
          </p>
          <p className="max-w-[68ch] text-base leading-relaxed text-foreground/80 mt-3">
            Each model&rsquo;s weight is recalculated every cycle. A model that has been wrong about
            {city} lately counts for less here than it did last week.
          </p>
          <RegionSelector selectedCity={city} onSelectCity={onSelectCity} />
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
            <ModelContribution selectedCity={city} />
            <ModelSkillPanel />
            <DataHealthPanel />
            <ModelComparison selectedCity={city} />
          </div>
          <ForecastTimeline selectedCity={city} phoneCompact />
        </div>
      </More>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Strip({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function HourlyStrip({ hours }: { hours: ForecastRecord[] }) {
  const slots = useMemo(() => {
    const sorted = [...hours].sort((a, b) => a.datetime.localeCompare(b.datetime));
    const now = new Date();
    const nowKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate(),
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:00`;

    let start = sorted.findIndex((h) => h.datetime.slice(0, 13) >= nowKey.slice(0, 13));
    if (start < 0) start = 0;

    const picked: ForecastRecord[] = [];
    for (let i = start; i < sorted.length && picked.length < 7; i += 3) picked.push(sorted[i]);
    return picked;
  }, [hours]);

  if (slots.length === 0) {
    return <EmptyStrip label="No hourly series published for this station yet" />;
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-border [scrollbar-width:none] touch-pan-x">
      <div
        className="grid gap-px min-w-[448px] sm:min-w-0"
        style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}
      >
        {slots.map((h, i) => {
          const label = h.datetime.split(' ')[1]?.slice(0, 5) ?? '--:--';
          const temp = h.blend_temperature;
          const rain = h.blend_rainfall;
          return (
            <div key={h.datetime} className="bg-card px-2 py-3 text-center">
              <div className="text-xs text-muted-foreground">{i === 0 ? 'Now' : label}</div>
              <div className="my-1.5 flex justify-center">
                <WeatherGlyph condition={conditionFor(rain ?? 0, temp ?? 25)} />
              </div>
              <div className="text-lg font-semibold tabular-nums text-foreground">
                {temp != null ? `${Math.round(temp)}°` : '—'}
              </div>
              <div className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                {rain != null && rain >= 0.1 ? `${rain.toFixed(1)}mm` : '—'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EmptyStrip({ label }: { label: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-6 text-center text-xs text-muted-foreground">
      {label}
    </div>
  );
}

function MiniStat({
  icon: Icon,
  label,
  value,
  decimals,
  unit,
  note,
}: {
  icon: (props: { size?: number; className?: string }) => React.ReactNode;
  label: string;
  value: number | null | undefined;
  decimals: number;
  unit?: string;
  note: string;
}) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon size={13} className="shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-2">
        <DeltaNumber
          value={value}
          decimals={decimals}
          unit={unit}
          showDelta={false}
          valueClassName="text-2xl sm:text-3xl font-semibold leading-none tracking-[-0.03em] text-foreground"
        />
      </div>
      <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{note}</p>
    </div>
  );
}

function WeatherGlyph({ condition }: { condition: 'clear' | 'cloud' | 'rain' | 'storm' }) {
  if (condition === 'clear') {
    return <SunGlyph size={22} className="text-data-temp-mid" />;
  }
  if (condition === 'storm') {
    return <StormGlyph size={22} className="text-data-rain" />;
  }
  if (condition === 'rain') {
    return <RainGlyph size={22} className="text-data-rain" />;
  }
  return <CloudGlyph size={22} className="text-muted-foreground" />;
}

/* ------------------------------------------------------------------ */

function buildDays(records: ForecastRecord[]): Day[] {
  if (!records || records.length === 0) return [];

  const byDay = new Map<string, ForecastRecord[]>();
  for (const r of records) {
    const key = r.datetime.slice(0, 10);
    const list = byDay.get(key) ?? [];
    list.push(r);
    byDay.set(key, list);
  }

  const out: Day[] = [];
  for (const [date, hours] of byDay) {
    const temps = hours.map((h) => h.blend_temperature).filter((t): t is number => t != null);
    const rains = hours.map((h) => h.blend_rainfall).filter((r): r is number => r != null);
    const winds = hours.map((h) => h.blend_wind_speed).filter((w): w is number => w != null);
    const totalRain = rains.length ? rains.reduce((a, b) => a + b, 0) : null;
    const d = new Date(`${date}T00:00:00`);
    out.push({
      key: date,
      date,
      weekday: d.toLocaleDateString('en-GB', { weekday: 'short' }),
      dayNumber: String(d.getDate()),
      month: d.toLocaleDateString('en-GB', { month: 'short' }),
      high: temps.length ? Math.max(...temps) : null,
      low: temps.length ? Math.min(...temps) : null,
      rainTotal: totalRain != null ? Math.round(totalRain * 10) / 10 : null,
      maxWind: winds.length ? Math.max(...winds) : null,
      icon: conditionFor(totalRain ?? 0, temps.length ? Math.max(...temps) : 0),
      hours: hours.sort((a, b) => a.datetime.localeCompare(b.datetime)),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
}

function conditionFor(rain: number, temp: number): 'clear' | 'cloud' | 'rain' | 'storm' {
  if (rain >= 12) return 'storm';
  if (rain >= 1.5) return 'rain';
  if (rain >= 0.1) return 'cloud';
  return temp >= 32 ? 'clear' : 'cloud';
}

function buildSentence({
  city,
  today,
  live,
  decision,
}: {
  city: string;
  today?: Day;
  live: LiveConditions | null;
  decision: DecisionPayload | null;
}): string {
  if (!today) {
    return `The engine has not published ${city} yet.`;
  }

  const clauses: string[] = [];
  if (today.rainTotal != null) {
    if (today.rainTotal >= 15) clauses.push('expect waterlogging on the main roads');
    else if (today.rainTotal >= 5) clauses.push('carry an umbrella');
    else if (today.rainTotal >= 1) clauses.push('expect a few passing showers');
  }

  if (today.high != null) {
    if (today.high >= 40) clauses.push('keep out of the sun between noon and three');
    else if (today.high >= 35) clauses.push('drink water through the afternoon');
    else if (today.high >= 20 && (today.rainTotal ?? 0) < 1) clauses.push('it is comfortable outside');
  }

  if (today.maxWind != null) {
    if (today.maxWind >= 45) clauses.push('gusts will take the edge off two-wheelers');
    else if (today.maxWind >= 25) clauses.push('it is breezy in the open');
  }

  if (clauses.length === 0) {
    return `Nothing in ${city} needs planning around today: it is a quiet day.`;
  }

  const action = clauses.join(', ');
  const agree = decision?.records?.[0]?.disagreement_class;
  const tail =
    agree === 'STRONG_AGREEMENT'
      ? ' The models agree closely on this.'
      : agree === 'MIXED_SPLIT'
      ? ' The models split on the details. Treat the last few degrees as approximate.'
      : '';

  const humidity = live?.current.humidity;
  const feel = humidity != null && humidity >= 75 ? ' Humid air makes it feel heavier than it is.' : '';

  return `${action.charAt(0).toUpperCase()}${action.slice(1)}.${tail}${feel}`;
}

function certaintyNote(score: number | null): string {
  if (score == null) return 'Not published';
  if (score >= 75) return 'The models back each other up.';
  if (score >= 55) return 'The models mostly agree.';
  return 'The models disagree on details.';
}

function humidityNote(pct: number): string {
  if (pct >= 80) return 'Sticky air.';
  if (pct >= 60) return 'A little humid.';
  if (pct >= 35) return 'Comfortable.';
  return 'Dry air.';
}

function rainNote(mm: number): string {
  if (mm >= 15) return 'Waterlogging likely.';
  if (mm >= 5) return 'Take an umbrella.';
  if (mm >= 1) return 'A few showers.';
  return 'Dry.';
}

function windNote(kmh: number): string {
  if (kmh >= 45) return 'Gusts. Careful.';
  if (kmh >= 25) return 'Breezy in the open.';
  return 'Calm.';
}
