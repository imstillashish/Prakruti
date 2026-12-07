'use client';
import { useState, useMemo } from 'react';
import { Sparkles, Sliders, Check, Flame, CloudRain, Wind, AlertTriangle } from '@/components/icons';
import { RpiData, RpiPriority } from '@/types';
import { ModelEmblem } from '@/components/common/ModelEmblem';
import { INK, SERIES } from '@/lib/palette';
import { LoadingState } from '@/components/ui/LoadingState';
import { AnimatedTabs } from '@/components/ui/animated-tabs';

interface StationDossierProps {
  rpiData: RpiData | null;
  stations: RpiData[];
  onSelectCity: (city: string) => void;
  isLoading?: boolean;
}

const MODEL_INFO: Record<
  string,
  { label: string; hex: string; desc: string }
> = {
  ECMWF: {
    label: 'ECMWF IFS',
    hex: SERIES.ECMWF,
    desc: 'European Centre (Primary Precipitation Bias Weight)',
  },
  ICON: {
    label: 'ICON Seamless',
    hex: SERIES.ICON,
    desc: 'German Weather Service (Convective & Boundary Layer Precision)',
  },
  GFS: {
    label: 'GFS Global',
    hex: SERIES.GFS,
    desc: 'NOAA NCEP (Synoptic Circulation & Jet Stream Tracking)',
  },
  GEM: {
    label: 'GEM Canada',
    hex: SERIES.GEM,
    desc: 'Environment Canada (Surface Temperature & Dewpoint)',
  },
  JMA: {
    label: 'JMA GSM',
    hex: SERIES.JMA,
    desc: 'Japan Meteorological Agency global model',
  },
  UKMO: {
    label: 'UKMO Seamless',
    hex: SERIES.UKMO,
    desc: 'UK Met Office global model',
  },
};

const PRIORITY_BADGE_STYLE: Record<
  RpiPriority,
  { bg: string; text: string; border: string; label: string }
> = {
  Low: {
    bg: 'bg-success/10',
    text: 'text-data-ok-text',
    border: 'border-success/30',
    label: 'LOW RISK',
  },
  Moderate: {
    bg: 'bg-secondary',
    text: 'text-foreground',
    border: 'border-border',
    label: 'MODERATE RISK',
  },
  High: {
    bg: 'bg-warning/10',
    text: 'text-warning',
    border: 'border-warning/30',
    label: 'HIGH RISK',
  },
  Critical: {
    bg: 'bg-destructive/10',
    text: 'text-destructive',
    border: 'border-destructive/30',
    label: 'CRITICAL HAZARD',
  },
};

export function StationDossier({
  rpiData,
  stations,
  onSelectCity,
  isLoading = false,
}: StationDossierProps) {
  const [activeTab, setActiveTab] = useState<'risk' | 'ndma' | 'hotspots'>('risk');
  const [ndmaCategory, setNdmaCategory] = useState<'all' | 'rain' | 'heat' | 'wind'>('all');
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<string>>(new Set());

  // Dominant model information — null when the engine hasn't attributed one.
  const domModel = rpiData?.dominantModel == null ? null : rpiData.dominantModel.toUpperCase();
  const modelMeta = domModel ? (MODEL_INFO[domModel] || MODEL_INFO['ECMWF']) : null;
  const weights = rpiData?.modelWeights ?? null;
  const priority = rpiData?.priority || 'Moderate';
  const badgeStyle = PRIORITY_BADGE_STYLE[priority] || PRIORITY_BADGE_STYLE['Moderate'];

  // National Hotspots sorted descending by rpiScore
  const sortedHotspots = useMemo(() => {
    return [...stations].sort((a, b) => (b.rpiScore || 0) - (a.rpiScore || 0));
  }, [stations]);

  // Filtered NDMA recommendations
  const filteredRecs = useMemo(() => {
    if (!rpiData || !rpiData.recommendations) return [];
    if (ndmaCategory === 'all') return rpiData.recommendations;
    return rpiData.recommendations.filter(
      (r) => r.category === ndmaCategory || (ndmaCategory === 'rain' && r.category === 'general')
    );
  }, [rpiData, ndmaCategory]);

  const toggleAcknowledge = (id: string) => {
    setAcknowledgedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="h-full flex flex-col rounded-lg border border-border bg-card overflow-hidden">
      {/* Dossier Pinned Header */}
      <div className="shrink-0 p-3.5 border-b border-border bg-card">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground truncate">
                {rpiData?.city || 'Loading Station…'}
              </h2>
              <span className="text-xs text-muted-foreground font-mono">
                {rpiData?.state || 'India'}
              </span>
            </div>
            {/* No truncate: at tablet this card is ~266px and the coordinate
                pair ellipsized to "Coordinates: 2…". It wraps instead. */}
            <p className="text-[12px] text-muted-foreground font-mono">
              Coordinates: {rpiData?.lat?.toFixed(2) || '26.45'}°N, {rpiData?.lon?.toFixed(2) || '80.33'}°E
            </p>
          </div>

          {rpiData && (
            <div className="text-right shrink-0">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11.5px] font-mono font-bold border ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
              >
                {badgeStyle.label}
              </span>
              <div className="text-xs font-mono font-bold text-foreground mt-0.5">
                Risk {rpiData.rpiScore}/100
              </div>
            </div>
          )}
        </div>

        {/* Tab switcher */}
        <AnimatedTabs
          tabs={[
            { id: 'risk', label: 'Risk' },
            { id: 'ndma', label: `Advice (${rpiData?.recommendations?.length || 0})` },
            { id: 'hotspots', label: `Hotspots (${stations.length})` },
          ]}
          activeTab={activeTab}
          onChange={(tab) => setActiveTab(tab)}
          layoutId="station-dossier-tabs"
          size="sm"
          ariaLabel="Station dossier tabs"
          className="w-full"
        />
      </div>

      {/* Scrollable Interior Panel */}
      <div className="flex-1 overflow-y-auto p-3.5 divide-y divide-border">
        {isLoading && !rpiData ? (
          <LoadingState
            label="Loading the station"
            hint={`Loading the ${activeTab} view`}
            rows={4}
            className="h-64 border-0 bg-transparent"
          />
        ) : activeTab === 'risk' && rpiData ? (
          <div className="divide-y divide-border">
            {/* Risk Index Overview (flat hairline columns) */}
            <div className="pb-3.5">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-foreground shrink-0" />
                  What&rsquo;s driving the risk
                </span>
                <span className="text-[12px] font-mono text-muted-foreground">
                  Agreement / Confidence: <strong className="text-data-ok-text">{rpiData.confidence}%</strong>
                </span>
              </div>

              <div className="grid grid-cols-3 divide-x divide-border border-y border-border py-2 text-center">
                <div className="px-1">
                  <div className="text-[12px] text-muted-foreground flex items-center justify-center gap-1">
                    <CloudRain className="w-3 h-3 text-data-rain shrink-0" /> Rain
                  </div>
                  <div className="text-xs font-mono font-bold text-foreground mt-0.5">
                    {rpiData.rainRisk}%
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[12px] text-muted-foreground flex items-center justify-center gap-1">
                    <Flame className="w-3 h-3 text-destructive shrink-0" /> Heat
                  </div>
                  <div className="text-xs font-mono font-bold text-foreground mt-0.5">
                    {rpiData.heatRisk}%
                  </div>
                </div>
                <div className="px-1">
                  <div className="text-[12px] text-muted-foreground flex items-center justify-center gap-1">
                    <Wind className="w-3 h-3 text-foreground shrink-0" /> Wind
                  </div>
                  <div className="text-xs font-mono font-bold text-foreground mt-0.5">
                    {rpiData.windRisk}%
                  </div>
                </div>
              </div>
            </div>

            {/* Dominant Model */}
            <div className="py-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-foreground shrink-0" />
                  <span className="text-xs font-semibold text-foreground">Which model to trust most</span>
                </div>
                <span
                  className="px-2 py-0.5 rounded text-[12px] font-mono font-semibold flex items-center gap-1.5"
                  style={domModel && modelMeta ? { backgroundColor: modelMeta.hex, color: INK.onPrimary } : undefined}
                >
                  {domModel && modelMeta ? (
                    <>
                      <ModelEmblem method={domModel} size={14} />
                      <span>{domModel} Leads</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Unattributed</span>
                  )}
                </span>
              </div>
              <div className="text-xs text-muted-foreground leading-relaxed">
                {domModel && modelMeta ? (
                  <>
                    <strong className="text-foreground">{modelMeta.label}</strong> has been most accurate for {rpiData.city} over the scored period.
                    {weights && domModel && weights[domModel.toLowerCase() as keyof typeof weights] != null
                      ? ` It carries ${weights[domModel.toLowerCase() as keyof typeof weights]}% of this answer.`
                      : ''}
                  </>
                ) : (
                  <>Model attribution for {rpiData.city} isn&apos;t available from the engine right now.</>
                )}
              </div>
            </div>

            {/* Kalman Weight Bars */}
            <div className="pt-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-foreground shrink-0" />
                  How much each model counts
                </span>
                <span className="text-[12px] text-muted-foreground">Share of the answer</span>
              </div>

              {weights ? (
                <div className="space-y-2 text-xs font-mono">
                  {Object.entries(weights).map(([model, value]) => {
                    const meta = MODEL_INFO[model.toUpperCase()] || MODEL_INFO.ECMWF;
                    return (
                      <div key={model}>
                        <div className="flex justify-between items-center mb-0.5">
                          <span className="flex items-center gap-1.5 text-[12px] text-foreground">
                            <ModelEmblem method={model} size={14} />
                            <span className="w-3 h-1.5 rounded-xs border border-border/60 shadow-2xs shrink-0" style={{ backgroundColor: meta.hex }} />
                            <span>{meta.label}</span>
                          </span>
                          <span className="font-bold text-foreground">{value.toFixed(1)}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-secondary overflow-hidden">
                          <div className="h-full" style={{ backgroundColor: meta.hex, width: `${value}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[12px] text-muted-foreground leading-relaxed">
                  Kalman weight shares aren&apos;t published by the engine right now. Bars will appear once the weight table is reachable.
                </p>
              )}
            </div>
          </div>
        ) : activeTab === 'ndma' && rpiData ? (
          <div className="space-y-3 border-none">
            {/* Filter buttons */}
            <AnimatedTabs
              tabs={[
                { id: 'all', label: 'All Alerts' },
                { id: 'rain', label: 'Rain' },
                { id: 'heat', label: 'Heat' },
                { id: 'wind', label: 'Wind' },
              ]}
              activeTab={ndmaCategory}
              onChange={(cat) => setNdmaCategory(cat)}
              layoutId="dossier-ndma-cat"
              size="sm"
              ariaLabel="Advice category"
            />

            {/* Recommendations list (flat hairline rows) */}
            {filteredRecs.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No active actions required for {ndmaCategory} under current baseline.
              </div>
            ) : (
              <div className="divide-y divide-border border-t border-border">
                {filteredRecs.map((rec) => {
                  const ack = acknowledgedIds.has(rec.id);
                  return (
                    <div
                      key={rec.id}
                      className={`py-3 transition-opacity ${ack ? 'opacity-70' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[12px] font-mono font-semibold ${
                                rec.priority === 'critical'
                                  ? 'bg-destructive/10 text-destructive border border-destructive/20'
                                  : rec.priority === 'high'
                                  ? 'bg-warning/10 text-warning border border-warning/20'
                                  : 'bg-secondary text-muted-foreground'
                              }`}
                            >
                              {rec.priority}
                            </span>
                            <span className="text-xs font-semibold text-foreground">
                              {rec.title}
                            </span>
                          </div>
                          <div className="text-[12px] font-mono text-muted-foreground mt-0.5">
                            Dept: {rec.department} · Code: {rec.actionCode}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleAcknowledge(rec.id)}
                          aria-pressed={ack}
                          className={`shrink-0 min-h-[44px] lg:min-h-[32px] px-3 rounded-md text-[12px] font-mono transition-colors cursor-pointer border inline-flex items-center gap-1 touch-manipulation ${
                            ack
                              ? 'gradient-animated-amber gradient-state text-white border-transparent font-semibold'
                              : 'bg-card hover:bg-secondary text-muted-foreground border-border'
                          }`}
                        >
                          {ack && <Check size={12} className="shrink-0" />}
                          <span>{ack ? 'Standby Active' : 'Standby'}</span>
                        </button>
                      </div>

                      <p className="text-[12px] text-muted-foreground leading-relaxed">
                        {rec.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'hotspots' ? (
          <div className="divide-y divide-border border-none">
            <div className="text-[12px] text-muted-foreground pb-2">
              Top 10 High-Risk Districts (select to inspect):
            </div>
            {sortedHotspots.slice(0, 10).map((st, idx) => {
              const isSelected = rpiData?.city.toLowerCase() === st.city.toLowerCase();
              const pStyle = PRIORITY_BADGE_STYLE[st.priority] || PRIORITY_BADGE_STYLE['Moderate'];
              return (
                <button
                  key={st.city}
                  type="button"
                  onClick={() => onSelectCity(st.city)}
                  className={`w-full min-h-[44px] py-2.5 px-2 text-left flex items-center justify-between transition-colors cursor-pointer touch-manipulation ${
                    isSelected
                      ? 'bg-action-soft/45'
                      : 'hover:bg-secondary/60'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 text-center text-xs font-mono font-bold text-muted-foreground shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate">
                        {st.city}
                      </div>
                      <div className="text-[12px] font-mono text-muted-foreground truncate">
                        {st.state} · {st.dominantModel || 'Unattributed'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-xs font-mono font-bold text-foreground">
                      {st.rpiScore}
                    </span>
                    <span className="text-[12px] font-mono text-muted-foreground">/100</span>
                    <div className={`text-[12px] font-mono font-semibold ${pStyle.text}`}>
                      {st.priority}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
