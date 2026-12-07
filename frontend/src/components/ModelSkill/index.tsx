'use client';
import { useState, useEffect, useMemo } from 'react';
import { Panel } from '@/components/shell/Panel';
import { Award } from '@/components/icons';
import { ModelEmblem } from '@/components/common/ModelEmblem';
import { LoadingState } from '@/components/ui/LoadingState';
import { AnimatedTabs } from '@/components/ui/animated-tabs';
import { DeltaNumber } from '@/components/ui/delta-number';
import { getModelLeaderboard } from '@/lib/api';
import type { LeaderboardRow } from '@/lib/api';
import { METHOD_COLOR, SERIES } from '@/lib/palette';
import type { ModelName } from '@/lib/palette';

type Period = '7 Days' | '30 Days' | '61 Days';

const PERIOD_TABS: readonly { id: Period; label: string }[] = [
  { id: '7 Days', label: '7 Days' },
  { id: '30 Days', label: '30 Days' },
  { id: '61 Days', label: '61 Days' },
];

/**
 * The methods shown, in the order the leaderboard publishes them. The keys are
 * leaderboard method ids: the panel reads its numbers from the same scored
 * table the Rankings page shows, so the two can never disagree.
 *
 * `label` names the row. `short` is the name for prose, without the detail
 * that belongs in the table.
 */
const MODELS = [
  { key: 'ecmwf', label: 'ECMWF IFS (0.25°)', short: 'ECMWF' },
  { key: 'weighted_blend', label: 'Hybrid AI-NWP Blend', short: 'Prakruti blend' },
  { key: 'equal_avg', label: 'Ensemble Mean', short: 'Ensemble mean' },
  { key: 'gfs', label: 'GFS Seamless', short: 'GFS' },
  { key: 'icon', label: 'ICON Seamless', short: 'ICON' },
  { key: 'jma', label: 'JMA GSM', short: 'JMA' },
  { key: 'ukmo', label: 'UK Met Office', short: 'UK Met Office' },
  { key: 'persistence', label: "Yesterday's weather", short: "Yesterday's weather" },
] as const;

const PERIOD_WINDOW: Record<Period, number | undefined> = {
  '7 Days': 7,
  '30 Days': 30,
  '61 Days': undefined,
};

export type SkillFinding = {
  blendMae: number;
  bestModel: string;
  bestModelMae: number;
  /** True when the blend beats every single model on this window. */
  blendWins: boolean;
};

export function ModelSkillPanel({
  collapsibleOnPhone,
  collapsibleOnTablet,
  onFinding,
}: {
  collapsibleOnPhone?: boolean;
  collapsibleOnTablet?: boolean;
  /** Reports the headline finding so the page can state it from the data. */
  onFinding?: (finding: SkillFinding) => void;
}) {
  const [period, setPeriod] = useState<Period>('7 Days');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    getModelLeaderboard({ board: 'accuracy', variable: 'temperature', geo: 'IN' })
      .then((data) => {
        if (!mounted) return;
        setRows(data?.rows ?? []);
        setIsLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setFailed(true);
        setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  /**
   * The scored table carries one row per method per window. The window that
   * matches the selected period is used; the full-window row (no
   * `window_days`) backs the 61-day period.
   */
  const scoped = useMemo(() => {
    const window = PERIOD_WINDOW[period];
    return rows.filter((r) =>
      r.metric === 'mae'
        ? window === undefined
          ? r.window_days === null
          : r.window_days === window
        : false,
    );
  }, [rows, period]);

  const tableRows = useMemo(() => {
    const byMethod = new Map(scoped.map((r) => [r.method, r]));
    return MODELS.map((m) => {
      const row = byMethod.get(m.key);
      return {
        ...m,
        rmse: row?.value ?? null,
        rank: row?.rank ?? null,
        n: row?.n ?? null,
        color:
          SERIES[m.key as ModelName] ||
          (row?.tier === 'blend'
            ? METHOD_COLOR.blend
            : row?.tier === 'baseline'
              ? METHOD_COLOR.baseline
              : METHOD_COLOR.neutral),
      };
    })
      .filter((m) => m.rmse !== null)
      .sort((a, b) => (a.rmse as number) - (b.rmse as number));
  }, [scoped]);

  const blend = tableRows.find((m) => m.key === 'weighted_blend');
  const bestModel = tableRows.find((m) => m.key !== 'weighted_blend' && m.key !== 'persistence');

  // Report the finding once the scored rows are in. The page header states the
  // headline from this, so the sentence can never drift from the table below it.
  useEffect(() => {
    if (!onFinding || !blend || !bestModel) return;
    if (blend.rmse == null || bestModel.rmse == null) return;
    onFinding({
      blendMae: blend.rmse,
      bestModel: bestModel.short,
      bestModelMae: bestModel.rmse,
      blendWins: blend.rmse < bestModel.rmse,
    });
  }, [onFinding, blend, bestModel]);

  return (
    <Panel
      title="Average miss per model"
      subtitle="How far each model was off. Smaller is better."
      term="skillScore"
      collapsibleOnPhone={collapsibleOnPhone}
      collapsibleOnTablet={collapsibleOnTablet}
      actions={
        <AnimatedTabs
          tabs={PERIOD_TABS}
          activeTab={period}
          onChange={setPeriod}
          layoutId="model-skill-period"
          size="sm"
          ariaLabel="Verification window"
        />
      }
    >
      <div>
        {isLoading && (
          <LoadingState label="Loading skill scores" rows={3} className="border-0 bg-transparent" />
        )}
        {!isLoading && failed && (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Skill scores unavailable: the engine has not published verification for this window.
          </div>
        )}
        {!isLoading && !failed && tableRows.length === 0 && (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Skill scores unavailable: the engine has not published verification for this window.
          </div>
        )}
        {!isLoading && tableRows.length > 0 && (
          <div className="divide-y divide-border border-y border-border">
            {tableRows.map((m, i) => (
              <div
                key={m.key}
                className={`flex items-center gap-2.5 py-2.5 px-2 transition-colors ${
                  i === 0 ? 'bg-action-soft/40' : 'hover:bg-secondary/50'
                }`}
              >
                <ModelEmblem method={m.key} size={16} />
                <span
                  className="w-3 h-1.5 rounded-xs border border-border/60 shadow-2xs shrink-0"
                  style={{ backgroundColor: m.color }}
                />
                <span className={`text-xs flex-1 min-w-0 truncate ${i === 0 ? 'font-semibold text-foreground' : 'text-foreground'}`}>
                  {m.label}
                </span>
                {i === 0 && (
                  <span className="flex items-center gap-1 rounded-full text-[12px] font-semibold text-data-ok-text bg-success/10 px-2 py-0.5 border border-success/20 shrink-0">
                    <Award size={11} /> Best
                  </span>
                )}
                <DeltaNumber
                  value={m.rmse}
                  decimals={2}
                  goodDirection="down"
                  showDelta={false}
                  valueClassName="text-xs font-bold text-foreground"
                />
                <span className="text-[12px] font-mono text-muted-foreground w-14 text-right shrink-0">MAE °C</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {blend?.rmse != null && bestModel?.rmse != null && (
        <div className="bulletin-rule mt-3.5 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <span>Blend vs best single model ({bestModel.label}):</span>
            <DeltaNumber
              value={blend.rmse}
              previousValue={bestModel.rmse}
              decimals={2}
              unit=" °C"
              deltaUnit=" °C"
              goodDirection="down"
              valueClassName="text-xs font-semibold text-foreground"
            />
          </div>
          <span className="text-[12px]">
            {blend.rmse < bestModel.rmse
              ? `${Math.round((1 - blend.rmse / bestModel.rmse) * 100)}% lower error on this window.`
              : `Single model leads by ${Math.round((blend.rmse / bestModel.rmse - 1) * 100)}% on this window.`}
          </span>
        </div>
      )}
    </Panel>
  );
}
