'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { Layers, MapPin, CheckCircle, Sliders, ShieldCheck } from '@/components/icons';
import { SectionBanner } from '@/components/shell/SectionBanner';
import { ModelEmblem } from '@/components/common/ModelEmblem';
import { RpiData } from '@/types';
import { INK, SERIES } from '@/lib/palette';
import { LoadingState } from '@/components/ui/LoadingState';

// Dynamic import with SSR disabled for Leaflet
const RealTrustAtlasMap = dynamic(() => import('./RealTrustAtlasMap'), {
  ssr: false,
  loading: () => (
    <LoadingState
      label="Starting the AI weather engine"
      hint="This can take up to 60 seconds"
      rows={6}
      className="h-[540px]"
    />
  ),
});

interface ModelTrustAtlasProps {
  rpiData: RpiData;
  stations: RpiData[];
  onSelectCity: (city: string) => void;
}

const MODEL_COLOR_CONFIG: Record<
  string,
  { label: string; bg: string; text: string; hex: string; desc: string }
> = {
  ECMWF: {
    label: 'ECMWF IFS',
    bg: 'bg-series-1',
    text: 'text-foreground',
    hex: SERIES.ECMWF,
    desc: 'European Centre for Medium-Range Weather Forecasts (Primary Precipitation Bias Weight)',
  },
  ICON: {
    label: 'ICON Seamless',
    bg: 'bg-series-2',
    text: 'text-foreground',
    hex: SERIES.ICON,
    desc: 'German Weather Service (High Convective & Thermal Precision)',
  },
  GFS: {
    label: 'GFS Global',
    bg: 'bg-series-3',
    text: 'text-foreground',
    hex: SERIES.GFS,
    desc: 'NOAA NCEP (Synoptic Circulation & Jet Stream Boundary Tracking)',
  },
  GEM: {
    label: 'GEM Canada',
    bg: 'bg-series-4',
    text: 'text-foreground',
    hex: SERIES.GEM,
    desc: 'Environment and Climate Change Canada (Surface Temperature & Dewpoint)',
  },
  JMA: {
    label: 'JMA GSM',
    bg: 'bg-series-5',
    text: 'text-foreground',
    hex: SERIES.JMA,
    desc: 'Japan Meteorological Agency global model',
  },
  UKMO: {
    label: 'UKMO Seamless',
    bg: 'bg-series-6',
    text: 'text-foreground',
    hex: SERIES.UKMO,
    desc: 'UK Met Office global model',
  },
};

export function ModelTrustAtlas({ rpiData, stations, onSelectCity }: ModelTrustAtlasProps) {
  const domModel = rpiData.dominantModel == null ? null : rpiData.dominantModel.toUpperCase();
  const modelInfo = domModel ? (MODEL_COLOR_CONFIG[domModel] || MODEL_COLOR_CONFIG['ECMWF']) : null;
  const weights = rpiData.modelWeights ?? null;

  return (
    <section className="relative overflow-hidden rounded-lg border border-border bg-card">
      {/* Header bar */}
      <SectionBanner
        icon={Layers}
        title="Which model to trust, where"
        pill="Six models, weighted by past accuracy"
        subline="Each marker shows the model that has been most accurate in that area"
        chip={
          <span className="flex items-center gap-2 text-xs font-mono text-muted-foreground bg-secondary px-2.5 py-1 rounded-full border border-border">
            <MapPin size={12} className="text-success" />
            <span>
              Active: <strong className="text-foreground">{rpiData.city}</strong> ({rpiData.state})
            </span>
          </span>
        }
      />

      {/* Main Grid: Leaflet Map (Left 8 cols) + Adaptive Model Weights & Trust Telemetry (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 px-5 pt-5 pb-5 items-start">
        {/* Leaflet Trust Atlas Map (8 Cols) */}
        <div className="lg:col-span-8">
          <RealTrustAtlasMap
            stations={stations}
            selectedCity={rpiData.city}
            onSelectCity={onSelectCity}
          />
        </div>

        {/* Model Trust & Adaptive Weights Telemetry (4 Cols, flat hairline stack) */}
        <div className="lg:col-span-4 divide-y divide-border">
          {/* Dominant Model */}
          <div className="pb-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-success shrink-0" />
                <span className="text-sm font-semibold text-foreground">
                  Dominant model
                </span>
              </div>
              <span
                className="rounded-sm px-2 py-0.5 text-[12px] font-mono font-semibold flex items-center gap-1.5"
                style={domModel && modelInfo ? { backgroundColor: modelInfo.hex, color: INK.onPrimary } : undefined}
              >
                {domModel && modelInfo ? (
                  <>
                    <ModelEmblem method={domModel} size={14} />
                    <span>{domModel} Leads</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Unattributed</span>
                )}
              </span>
            </div>

            {domModel && modelInfo ? (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-xs text-foreground">{modelInfo.label}</span>
                  {weights && weights[domModel.toLowerCase() as keyof typeof weights] != null && (
                    <span className="text-xs font-mono font-bold" style={{ color: modelInfo.hex }}>
                      {weights[domModel.toLowerCase() as keyof typeof weights]}% Weight
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-muted-foreground leading-relaxed">{modelInfo.desc}</p>
              </div>
            ) : (
              <p className="text-[12px] text-muted-foreground leading-relaxed">
                The engine hasn&apos;t attributed a dominant model for {rpiData.city} yet. Attribution appears once the scoring feed answers.
              </p>
            )}

            <div className="flex items-center justify-between text-xs pt-1 text-muted-foreground">
              <span>Agreement / Confidence</span>
              <strong className="text-data-ok-text font-mono font-bold bg-success/10 px-1.5 py-0.5 rounded-sm border border-success/20">
                {rpiData.confidence}%
              </strong>
            </div>
          </div>

          {/* Adaptive Weight Percentages (Live Blending Mix) */}
          <div className="py-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-foreground shrink-0" />
                <span className="text-sm font-semibold text-foreground">
                  Adaptive blend weights
                </span>
              </div>
              <span className="text-[12px] text-muted-foreground" title="Corrected against observed weather each cycle">Corrected live</span>
            </div>

            {weights ? (
              <div className="space-y-3">
                {Object.entries(weights).map(([model, value]) => {
                  const key = model.toUpperCase();
                  const meta = MODEL_COLOR_CONFIG[key] || MODEL_COLOR_CONFIG.ECMWF;
                  return (
                    <div key={model}>
                      <div className="flex justify-between items-center text-xs mb-1 font-mono">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          <ModelEmblem method={model} size={15} />
                          <span className="w-3 h-1.5 rounded-xs border border-border/60 shadow-2xs shrink-0" style={{ backgroundColor: meta.hex }} />
                          {meta.label}
                        </span>
                        <span className="font-bold text-foreground">{value.toFixed(1)}%</span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-secondary">
                        <div className="h-full rounded-full" style={{ backgroundColor: meta.hex, width: `${value}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[12px] text-muted-foreground leading-relaxed">
                Live blend weights aren&apos;t published by the engine right now. The corrected mix will appear once the weight table is reachable.
              </p>
            )}

            <div className="mt-3 pt-2.5 border-t border-border flex items-center justify-between text-[12px] text-muted-foreground">
              <span>Weights Total</span>
              <strong className="text-foreground font-mono font-bold">{weights ? '100% Normalized' : '—'}</strong>
            </div>
          </div>

          {/* Operational Verification Checklist */}
          <div className="pt-4 text-xs text-muted-foreground space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-foreground text-[12px]">
              <CheckCircle className="w-3.5 h-3.5 text-success shrink-0" />
              <span>Multi-Model Verification Status</span>
            </div>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Weights shift after every forecast cycle. Station weights follow the marker you select.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
export default ModelTrustAtlas;
