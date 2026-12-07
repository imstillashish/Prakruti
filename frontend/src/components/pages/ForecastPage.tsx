'use client';

import { useEffect, useRef, useState } from 'react';
import { ForecastHero } from '@/components/ForecastHero';
import { ForecastTimeline } from '@/components/ForecastTimeline';
import { ModelComparison } from '@/components/ModelComparison';
import { WeatherMap } from '@/components/WeatherMap';
import { RegionSelector } from '@/components/RegionSelector';
import { PageHeader } from '@/components/shell/PageHeader';
import { More, Prose } from '@/components/plain/Plain';
import { CloudRain } from '@/components/icons';
import { getTimelineData } from '@/lib/api';
import type { CityForecast, TimelinePoint } from '@/types';

export function ForecastPage({
  selectedCity,
  onSelectCity,
}: {
  selectedCity: string | null;
  onSelectCity: (city: CityForecast | string) => void;
}) {
  const city = selectedCity ?? 'Kanpur';
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [loadedCity, setLoadedCity] = useState<string | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const deckRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let live = true;
    getTimelineData(city)
      .then((t) => {
        if (!live) return;
        setTimeline(t ?? []);
        setLoadedCity(city);
      })
      .catch(() => {
        if (!live) return;
        setTimeline([]);
        setLoadedCity(city);
      });
    return () => {
      live = false;
    };
  }, [city]);

  const isLoading = loadedCity === null && timeline.length === 0;
  const summary = describeWindow(timeline, city, isLoading);

  const jumpToSlide = (idx: number) => {
    setActiveSlide(idx);
    slideRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  };

  const handleDeckScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const width = slideRefs.current[0]?.offsetWidth ?? el.clientWidth * 0.84;
    const next = Math.min(1, Math.max(0, Math.round(el.scrollLeft / Math.max(1, width))));
    if (next !== activeSlide) setActiveSlide(next);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        icon={CloudRain}
        title="Forecast"
        answer={summary.answer}
        sub={summary.sub}
      />

      {/* PageHeader already states the verdict, so the hero becomes the evidence block. */}
      <ForecastHero selectedCity={city} showVerdict={false} />

      {/* Phone picks stations via the docked thumb bar; the region bar is tablet+ only. */}
      <div className="hidden sm:block">
        <RegionSelector selectedCity={city} onSelectCity={(c) => onSelectCity(c)} />
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              The next three days, hour by hour
            </h2>
            <p className="mt-1 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              The blended median and the range the models agree on. A wide band means the number is
              soft.
            </p>
          </div>

          {/* Phone slide switcher + numeric step indicator */}
          <div className="flex sm:hidden items-center gap-2">
            <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">
              {activeSlide + 1}/2
            </span>
            <div className="inline-flex items-center rounded-md border border-border bg-muted p-0.5">
              <button
                type="button"
                onClick={() => jumpToSlide(0)}
                aria-pressed={activeSlide === 0}
                className={`min-h-[44px] px-3 rounded-sm text-xs font-medium transition-colors touch-manipulation ${
                  activeSlide === 0
                    ? 'bg-action-soft text-action-hover font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Map
              </button>
              <button
                type="button"
                onClick={() => jumpToSlide(1)}
                aria-pressed={activeSlide === 1}
                className={`min-h-[44px] px-3 rounded-sm text-xs font-medium transition-colors touch-manipulation ${
                  activeSlide === 1
                    ? 'bg-action-soft text-action-hover font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                72h curve
              </button>
            </div>
          </div>
        </div>

        {/* Phone: horizontal snap deck with peek geometry. Tablet+: plain stack / 7-5 grid. */}
        <div
          ref={deckRef}
          onScroll={handleDeckScroll}
          className="carousel-snap-deck items-start -mx-3 gap-4 px-3 sm:mx-0 sm:grid sm:grid-cols-1 sm:items-stretch sm:gap-6 sm:overflow-visible sm:px-0 lg:grid-cols-12"
        >
          <div
            ref={(el) => {
              slideRefs.current[0] = el;
            }}
            className="w-[84vw] shrink-0 carousel-snap-item sm:w-auto sm:shrink lg:col-span-7"
          >
            <WeatherMap selectedCity={city} onSelectCity={onSelectCity} fillHeight />
          </div>
          <div
            ref={(el) => {
              slideRefs.current[1] = el;
            }}
            className="w-[88vw] shrink-0 carousel-snap-item sm:w-auto sm:shrink lg:col-span-5"
          >
            <ForecastTimeline selectedCity={city} phoneCompact />
          </div>
        </div>
      </section>

      <More label="What the band means, and where the numbers come from">
        <Prose>
          <p>
            The solid line is the blended median. The band covers the range where the real value
            usually lands. Eight times out of ten, it falls inside.
          </p>
          <p className="mt-3">
            A narrow band means the models agree. A wide band means they do not. When the band is wide,
            the single number in the headline is closer to a guess.
          </p>
          <p className="mt-3">
            Lead time widens the band for every model. Day three is always less certain than day one.
            The chart shows this happening rather than asking you to take it on faith.
          </p>
        </Prose>
      </More>

      <More label="Compare the models behind this forecast">
        <ModelComparison selectedCity={city} />
      </More>
    </div>
  );
}

/**
 * One sentence about the window, derived from the series.
 */
function describeWindow(
  points: TimelinePoint[],
  city: string,
  isLoading: boolean,
): { answer: string; sub: string } {
  if (isLoading) {
    return {
      answer: `Loading 72-hour forecast for ${city}…`,
      sub: 'Retrieving hourly blend and P10 to P90 spread across six weather models.',
    };
  }
  if (!points || points.length === 0) {
    return {
      answer: `No hourly series is published for ${city} yet.`,
      sub: 'The engine publishes after it has verified the cycle, usually within an hour of the run.',
    };
  }
  const wettest = points.reduce((a, b) => (b.rainfall > a.rainfall ? b : a));
  const hottest = points.reduce((a, b) => (b.temperature > a.temperature ? b : a));
  const windiest = points.reduce((a, b) => (b.wind > a.wind ? b : a));

  const wet = wettest.rainfall >= 1;
  const hot = hottest.temperature >= 35;
  const blowy = windiest.wind >= 35;

  const bits: string[] = [];
  if (wet) bits.push(`rain peaking at ${wettest.rainfall.toFixed(1)} mm`);
  if (hot) bits.push(`heat peaking at ${hottest.temperature.toFixed(0)}°C`);
  if (blowy) bits.push(`wind peaking at ${windiest.wind.toFixed(0)} km/h`);

  if (bits.length === 0) {
    return {
      answer: `Three quiet days in ${city}. No rain to plan around. Nothing extreme in heat or wind.`,
      sub: `Warmest point is ${hottest.temperature.toFixed(0)}°C. The models agree across all three days.`,
    };
  }

  const answer = `Over the next three days ${city} sees ${bits.join(', ')}.`;
  const sub = `Wettest around ${wettest.time}, warmest around ${hottest.time}. Scrub the timeline below to inspect the band for any step.`;
  return { answer, sub };
}
