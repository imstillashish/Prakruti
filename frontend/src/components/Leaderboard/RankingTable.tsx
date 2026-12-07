'use client';
import { Fragment, useState } from 'react';
import type { BenchmarkCard, LeaderboardRow, ModelCard } from '@/lib/api';
import type { LeaderboardMeasure } from './types';
import { METHOD_COLOR, SERIES } from '@/lib/palette';
import type { ModelName } from '@/lib/palette';
import { ModelEmblem } from '@/components/common/ModelEmblem';
import { DeltaNumber } from '@/components/ui/delta-number';
import { ChevronDown } from '@/components/icons';
import { ModelSourceCard, SourceToggle } from './ModelSourceCard';

interface RankingTableProps {
  rows: LeaderboardRow[];
  measure: LeaderboardMeasure;
  unit: string;
  geo: string;
  variable: string;
  windowDays?: number | 'full' | null;
  threshold?: number | null;
  leadDays?: number | null;
  cards?: Record<string, ModelCard> | null;
  benchmarkCard?: BenchmarkCard | null;
}

const METHOD_LABELS: Record<string, string> = {
  weighted_blend: 'Prakruti Blend',
  equal_avg: 'Equal Average',
  persistence: 'Persistence (lag-24h)',
  ecmwf: 'ECMWF IFS',
  gfs: 'NOAA GFS',
  icon: 'DWD ICON',
  gem: 'CMC GEM',
};

/** Canonical benchmark ID for the current view's spec card (F-04 convention). */
function benchSpecId(c: BenchmarkCard): string {
  const board = c.board === 'accuracy' ? 'ACC' : c.board === 'extreme' ? 'EXT' : 'LD';
  const vt = c.variable === 'rainfall' ? 'RAIN' : c.variable === 'temperature' ? 'TEMP' : 'WIND';
  const dim =
    c.board === 'accuracy'
      ? c.window_days != null
        ? `W${c.window_days}`
        : 'WFULL'
      : c.board === 'extreme'
      ? `T${c.threshold}`
      : `D${c.lead_days}`;
  return `BM-${board}-${vt}-${dim}`;
}

export function RankingTable({
  rows,
  measure,
  unit,
  geo,
  variable,
  windowDays,
  threshold,
  leadDays,
  cards,
  benchmarkCard,
}: RankingTableProps) {
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [showMethod, setShowMethod] = useState(false);

  if (!rows || rows.length === 0) {
    const isExtreme = measure === 'extreme';
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
        {isExtreme
          ? 'No scorecard published for this context because nothing crossed the threshold in the window.'
          : 'No scorecard published for this context.'}
      </div>
    );
  }

  const metricName = measure === 'extreme' ? 'CSI' : 'MAE';
  const metricLabel = measure === 'extreme' ? 'Extreme-event score' : 'Average error';
  const metricDirection = measure === 'extreme' ? 'higher is better' : 'lower is better';
  const goodDir = measure === 'extreme' ? 'up' : 'down';
  const colSpan = measure === 'extreme' ? 8 : 7;

  const lowSampleCount = rows.filter((r) => r.low_sample === 1).length;

  return (
    <div className="space-y-4">
      {/* Mobile Card Reflow (<640px) */}
      <div className="block sm:hidden space-y-2">
        {rows.map((row) => {
          const rowKey = `${row.board}-${row.geo}-${row.variable}-${row.method}`;
          const mKey = row.method.toUpperCase();
          const seriesColor = SERIES[mKey as ModelName] || (row.tier === 'blend' ? METHOD_COLOR.blend : METHOD_COLOR.baseline);
          const ciDiff =
            row.ci_high !== null && row.ci_low !== null
              ? ((row.ci_high - row.ci_low) / 2).toFixed(2)
              : null;

          return (
            <div
              key={`${row.board}-${row.geo}-${row.variable}-${row.method}`}
              className={`rounded-lg border p-3 space-y-2 ${
                row.tier === 'blend' ? 'border-action/30 bg-action-soft/35' : 'border-border bg-card'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-base font-bold text-foreground">
                    #{row.rank}
                  </span>
                  {row.rank_low !== null && row.rank_high !== null && (
                    <span className="text-[12px] font-mono text-muted-foreground">
                      ({row.rank_low}↔{row.rank_high})
                    </span>
                  )}
                  <ModelEmblem method={row.method} size={16} />
                  <span
                    className="w-3 h-1.5 rounded-xs border border-border/60 shadow-2xs shrink-0"
                    style={{ backgroundColor: seriesColor }}
                  />
                  <span className="font-medium text-sm text-foreground truncate">
                    {METHOD_LABELS[row.method] || row.method}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {row.tier === 'blend' && (
                    <span className="text-[11.5px] font-mono font-semibold px-1.5 py-0.5 rounded-xs bg-action-soft text-action-hover border border-action/20">
                      ours
                    </span>
                  )}
                  <span className="text-[11.5px] font-mono px-1.5 py-0.5 rounded-xs bg-muted text-muted-foreground border border-border">
                    {row.tier}
                  </span>
                  {row.low_sample === 1 && (
                    <span className="text-[11.5px] font-mono px-1.5 py-0.5 rounded-xs border border-warning/30 bg-warning/10 text-warning">
                      low n
                    </span>
                  )}
                </div>
              </div>

              {/* Primary Score */}
              <div className="flex items-center justify-between border-t border-border/60 pt-2 font-mono">
                <span className="text-xs text-muted-foreground">{metricName} ({metricDirection})</span>
                <div className="flex items-center gap-2">
                  <div className="flex items-baseline gap-1">
                    <DeltaNumber
                      value={row.value}
                      decimals={2}
                      goodDirection={goodDir}
                      showDelta={false}
                      unit={unit ? ` ${unit}` : undefined}
                      valueClassName="text-sm font-semibold text-foreground"
                    />
                    {ciDiff !== null && <span className="text-muted-foreground text-xs font-normal">±{ciDiff}</span>}
                  </div>
                  <SourceToggle
                    iconOnly
                    label={METHOD_LABELS[row.method] || row.method}
                    open={openRow === rowKey}
                    onToggle={() => setOpenRow(openRow === rowKey ? null : rowKey)}
                  />
                </div>
              </div>

              {/* Secondary Decomposed Metrics */}
              <div className="grid grid-cols-3 gap-2 border-t border-border/60 pt-2 text-xs font-mono">
                {measure === 'extreme' ? (
                  <>
                    <div>
                      <span className="text-muted-foreground text-[11.5px] block">POD</span>
                      <span>{row.pod !== null ? row.pod.toFixed(2) : '—'}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-[12px] block">False alarms</span>
                      <span>{row.far !== null ? row.far.toFixed(2) : '—'}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-[12px] block">Events</span>
                      <span>{row.cases?.toLocaleString() ?? '—'}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span className="text-muted-foreground text-[12px] block">Worst misses</span>
                      <span>{row.rmse !== null ? `${row.rmse.toFixed(2)} ${unit}` : '—'}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-[12px] block">Drift</span>
                      <span>{row.bias !== null ? `${row.bias.toFixed(2)} ${unit}` : '—'}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-[12px] block">Matched hours</span>
                      <span>{row.n.toLocaleString()}</span>
                    </div>
                  </>
                )}
              </div>

              {openRow === rowKey && (
                <div className="border-t border-border pt-2">
                  <ModelSourceCard
                    method={row.method}
                    label={METHOD_LABELS[row.method] || row.method}
                    card={cards?.[row.method]}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Desktop & Tablet Table (sm:) */}
      <div className="hidden sm:block overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-border bg-muted/40 font-mono text-xs text-muted-foreground">
              <th className="py-2.5 px-4 w-16">Rank</th>
              <th className="py-2.5 px-4">Method</th>
              <th className="py-2.5 px-4">{metricLabel} ({unit})</th>
              <th className="py-2.5 px-4 w-32" title="95% confidence interval">Range</th>
              {measure === 'extreme' ? (
                <>
                  <th className="py-2.5 px-4 text-right" title="Probability of detection">Hits</th>
                  <th className="py-2.5 px-4 text-right" title="False alarm ratio">False alarms</th>
                  <th className="py-2.5 px-4 text-right" title="Equitable threat score">Skill</th>
                  <th className="py-2.5 px-4 text-right">Events</th>
                </>
              ) : (
                <>
                  <th className="py-2.5 px-4 text-right" title="Root mean square error">Worst misses ({unit})</th>
                  <th className="py-2.5 px-4 text-right" title="Mean signed error">Drift ({unit})</th>
                  <th className="py-2.5 px-4 text-right">Matched hours</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.map((row) => {
              const rowKey = `${row.board}-${row.geo}-${row.variable}-${row.method}`;
              const mKey = row.method.toUpperCase();
              const seriesColor = SERIES[mKey as ModelName] || (row.tier === 'blend' ? METHOD_COLOR.blend : METHOD_COLOR.baseline);
              const ciDiff =
                row.ci_high !== null && row.ci_low !== null
                  ? ((row.ci_high - row.ci_low) / 2).toFixed(2)
                  : null;

              // CI Whisker geometry
              let whiskerPos = 50;
              if (row.ci_high !== null && row.ci_low !== null && row.ci_high > row.ci_low) {
                whiskerPos = Math.max(
                  0,
                  Math.min(100, ((row.value - row.ci_low) / (row.ci_high - row.ci_low)) * 100)
                );
              }

              return (
                <Fragment key={rowKey}>
                <tr
                  className={`transition-colors hover:bg-muted/20 ${
                    row.tier === 'blend' ? 'bg-action-soft/40' : ''
                  }`}
                >
                  {/* Rank Cell */}
                  <td className="py-3 px-4 font-mono">
                    <div className="font-semibold text-foreground">#{row.rank}</div>
                    <div className="text-[11.5px] text-muted-foreground">
                      {row.rank_low !== null && row.rank_high !== null
                        ? `${row.rank_low} ↔ ${row.rank_high}`
                        : '—'}
                    </div>
                  </td>

                  {/* Method Cell */}
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <ModelEmblem method={row.method} size={16} />
                      <span
                        className="w-3 h-1.5 rounded-xs border border-border/60 shadow-2xs shrink-0"
                        style={{ backgroundColor: seriesColor }}
                      />
                      <span className="font-medium text-foreground">
                        {METHOD_LABELS[row.method] || row.method}
                      </span>
                      {row.tier === 'blend' && (
                        <span className="text-[11.5px] font-mono font-semibold px-1.5 py-0.5 rounded-xs bg-action-soft text-action-hover border border-action/20">
                          ours
                        </span>
                      )}
                      <span className="text-[11.5px] font-mono px-1.5 py-0.5 rounded-xs bg-muted text-muted-foreground border border-border">
                        {row.tier}
                      </span>
                      {row.low_sample === 1 && (
                        <span className="text-[11.5px] font-mono px-1.5 py-0.5 rounded-xs border border-warning/30 bg-warning/10 text-warning">
                          low n
                        </span>
                      )}
                      <SourceToggle
                        open={openRow === rowKey}
                        onToggle={() => setOpenRow(openRow === rowKey ? null : rowKey)}
                      />
                    </div>
                  </td>

                  {/* Score Cell */}
                  <td className="py-3 px-4 font-mono">
                    <div className="inline-flex items-baseline gap-1">
                      <DeltaNumber
                        value={row.value}
                        decimals={2}
                        goodDirection={goodDir}
                        showDelta={false}
                        valueClassName="font-semibold text-foreground"
                      />
                      {ciDiff !== null ? (
                        <span className="text-muted-foreground text-xs font-normal">±{ciDiff}</span>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </div>
                  </td>

                  {/* CI Whisker */}
                  <td className="py-3 px-4">
                    {row.ci_high !== null && row.ci_low !== null ? (
                      <div className="relative w-24 h-4 flex items-center">
                        <div className="absolute w-full h-[1px] bg-border" />
                        <div className="absolute left-0 h-2 w-[1px] bg-muted-foreground/60" />
                        <div className="absolute right-0 h-2 w-[1px] bg-muted-foreground/60" />
                        <div
                          className="absolute h-3 w-[2px] bg-foreground"
                          style={{ left: `${whiskerPos}%` }}
                        />
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground font-mono">—</span>
                    )}
                  </td>

                  {/* Decomposed Columns */}
                  {measure === 'extreme' ? (
                    <>
                      <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                        {row.pod !== null ? row.pod.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                        {row.far !== null ? row.far.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                        {row.ets !== null ? row.ets.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-foreground">
                        {row.cases?.toLocaleString() ?? '—'}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                        {row.rmse !== null ? row.rmse.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-muted-foreground">
                        {row.bias !== null ? row.bias.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-foreground">
                        {row.n.toLocaleString()}
                      </td>
                    </>
                  )}
                </tr>
                {openRow === rowKey && (
                  <tr className="bg-muted/20">
                    <td colSpan={colSpan} className="px-4 pb-4 pt-1">
                      <ModelSourceCard
                        method={row.method}
                        label={METHOD_LABELS[row.method] || row.method}
                        card={cards?.[row.method]}
                      />
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Disclosures & Metadata Footer (flat bulletin rules, no nested boxes) */}
      <div className="bulletin-rule pt-3 text-xs text-muted-foreground space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 font-mono text-[12px] sm:text-xs">
          <span>
            Ranked by {metricName} ({metricDirection}) · {variable} · {geo === 'IN' ? 'All India' : geo} ·{' '}
            {windowDays === 'full' || !windowDays ? 'Full window' : `${windowDays} days`}
            {threshold !== null && threshold !== undefined && ` · threshold ≥ ${threshold} ${unit}`}
            {leadDays !== null && leadDays !== undefined && ` · lead day ${leadDays}`}
          </span>
          <span className="flex items-center gap-2">
            {rows.length} methods evaluated
            <button
              type="button"
              onClick={() => setShowMethod(!showMethod)}
              aria-expanded={showMethod}
              className="relative inline-flex min-h-[44px] items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[12px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground touch-manipulation sm:hidden"
            >
              Methodology
              <ChevronDown
                size={12}
                className={`transition-transform motion-reduce:transition-none ${showMethod ? 'rotate-180' : ''}`}
              />
            </button>
          </span>
        </div>
        <div className={`${showMethod ? 'block' : 'hidden'} space-y-2 pt-1 sm:block`}>
          {benchmarkCard && (
            <div className="border-t border-border pt-2 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1 font-mono">
                <span className="text-[12px] font-semibold text-action">
                  {benchSpecId(benchmarkCard)}
                </span>
                <span className="text-[12px]">
                  {benchmarkCard.metric.primary} ({benchmarkCard.metric.direction})
                </span>
              </div>
              <div className="text-[12px] leading-snug">
                Truth: {benchmarkCard.truth_reference} · {benchmarkCard.sample_sizes.n_min?.toLocaleString() ?? '—'} pairs/method
                {benchmarkCard.sample_sizes.cases !== null &&
                  ` · ${benchmarkCard.sample_sizes.cases.toLocaleString()} events`}
                {benchmarkCard.uncertainty && ` · CI: ${benchmarkCard.uncertainty}`}
              </div>
              <div className="text-[12px] leading-snug text-muted-foreground">
                {benchmarkCard.evaluation_period.start} → {benchmarkCard.evaluation_period.end} ·{' '}
                {benchmarkCard.geography} · {benchmarkCard.seasonal_scope}
              </div>
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[12px] font-mono">
            <span>no composite index, constituents only (PRD §10.5.A)</span>
            <span>Unconditioned dimensions: weather_regime, season, geographic_unit</span>
          </div>
          <div className="text-[12px] text-muted-foreground">
            Confidence intervals (95%) and rank ranges published for national aggregate only.
            {lowSampleCount > 0 && ` ${lowSampleCount} method(s) flagged with low sample size.`}
          </div>
        </div>
      </div>
    </div>
  );
}
