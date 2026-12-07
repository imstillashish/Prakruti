'use client';
import { useEffect, useState } from 'react';
import type { LeaderboardMeta, CycleState } from '@/lib/api';
import { getCycleState } from '@/lib/api';
import { Check, Clock, AlertTriangle } from '@/components/icons';

interface HeroProps {
  meta: LeaderboardMeta | null;
}

export function Hero({ meta }: HeroProps) {
  const [cycle, setCycle] = useState<CycleState | null>(null);
  const [cycleError, setCycleError] = useState(false);

  useEffect(() => {
    let active = true;
    getCycleState()
      .then((data) => {
        if (!active) return;
        if (data) {
          setCycle(data);
          setCycleError(false);
        } else {
          setCycleError(true);
        }
      })
      .catch(() => {
        if (active) setCycleError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const models = ['ecmwf', 'gfs', 'icon', 'gem', 'jma', 'ukmo'];

  return (
    <header className="rounded-lg border border-border bg-card p-4 sm:p-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Editorial Heading & Context */}
        <div className="lg:col-span-8 space-y-3">
          <h1 className="text-[22px] font-semibold leading-[1.22] tracking-[-0.02em] text-foreground sm:text-[28px]">
            Ranked against the weather that actually happened
          </h1>
          <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
            Every rank is scored against station observations, kept separate by variable, window and
            lead time. The tables below never collapse those into one number.
          </p>

          {/* Hairline summary strip */}
          {meta ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3 text-xs font-mono tabular-nums text-foreground">
              <span>{meta.window?.start ?? '—'} to {meta.window?.end ?? '—'}</span>
              <span className="text-muted-foreground">·</span>
              <span>{meta.stations_scored ?? 45} stations</span>
              <span className="text-muted-foreground">·</span>
              <span>{meta.row_count?.toLocaleString() ?? '—'} scored hours</span>
              <span className="text-muted-foreground">·</span>
              <span>{meta.methods_ranked ?? 7} methods</span>
            </div>
          ) : (
            <div className="border-t border-border pt-3 text-xs font-mono text-muted-foreground">
              Loading scorecard…
            </div>
          )}
        </div>

        {/* Right: Live Cycle Rail (flat hairline column inside header) */}
        <div className="lg:col-span-4 w-full border-t border-border pt-4 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0 space-y-2.5">
          {cycleError ? (
            <div className="text-xs text-muted-foreground">
              Cycle state unavailable. Run the forecast pipeline.
            </div>
          ) : cycle ? (
            <>
              <div className="flex items-center justify-between text-xs font-mono text-foreground border-b border-border pb-2">
                <span className="font-semibold">Cycle {cycle.cycle_id}</span>
                <span className="text-muted-foreground">
                  {cycle.source_completeness?.available ?? 0}/{cycle.source_completeness?.expected ?? 6} sources
                </span>
              </div>
              <div className="hidden sm:block space-y-1.5">
                {models.map((modelKey) => {
                  const info = cycle.models?.[modelKey];
                  const isReceived = info?.status === 'received' || (info?.rows && info.rows > 0);
                  const isStale = info?.status === 'stale';

                  return (
                    <div
                      key={modelKey}
                      className="flex items-center justify-between text-xs font-mono"
                    >
                      <span className="font-semibold text-foreground">{modelKey.toUpperCase()}</span>
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        {isReceived ? (
                          <>
                            <Check size={14} className="text-success shrink-0" />
                            <span>received · {info?.rows?.toLocaleString() ?? 0} rows</span>
                          </>
                        ) : isStale ? (
                          <>
                            <Clock size={14} className="text-warning shrink-0" />
                            <span>stale (previous cycle)</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle size={14} className="text-destructive shrink-0" />
                            <span>missing</span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {cycle.source_completeness?.fallback && (
                <div className="pt-1.5 text-[12px] font-mono text-warning border-t border-border">
                  fallback blending in effect
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-muted-foreground font-mono animate-pulse">
              Loading cycle rail…
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
