'use client';
import { useState, useEffect } from 'react';
import { Panel } from '@/components/shell/Panel';
import { ChartState } from '@/components/spectrumui/charts/chart-engine';
import { ModelEmblem } from '@/components/common/ModelEmblem';
import { getModelCalibration } from '@/lib/api';
import type { CalibrationPayload } from '@/lib/api';

const VAR_SHORT: Record<string, string> = { temperature: 'Temp', rainfall: 'Rain', wind_speed: 'Wind' };
const VAR_UNIT: Record<string, string> = { temperature: '°C', rainfall: 'mm/h', wind_speed: 'km/h' };
const MODEL_DISPLAY: Record<string, string> = {
  ecmwf: 'ECMWF', gfs: 'GFS', icon: 'ICON', gem: 'GEM',
  jma: 'JMA', ukmo: 'UKMO',
};

function fmt(v: number | null | undefined, digits = 3): string {
  return v == null ? '—' : v.toFixed(digits);
}

export function ModelCalibration({ selectedCity = 'Kanpur' }: { selectedCity?: string }) {
  const [state, setState] = useState<{ city: string; data: CalibrationPayload | null }>({
    city: '',
    data: null,
  });

  useEffect(() => {
    let mounted = true;
    getModelCalibration({ city: selectedCity })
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
  const rows = (data?.bias_correction_diagnostic ?? [])
    .filter((r) => r.city.toLowerCase() === selectedCity.toLowerCase());

  return (
    <Panel
      title="Before and after correction"
      subtitle={`What the correction layers actually change for ${selectedCity}, measured out-of-sample`}
      term="calibration"
      collapsibleOnPhone
    >
      {isLoading && <ChartState status="loading" height={180} variant="rows" />}

      {!isLoading && !data && (
        <ChartState
          status="empty"
          height={180}
          variant="rows"
          empty={{
            title: 'Calibration diagnostics not published yet',
            description: 'Run the verification stage (ai/verify.py) to publish them.',
          }}
        />
      )}

      {!isLoading && data && (
        <div className="space-y-5">
          {/* Calibration chain: flat hairline-separated stages */}
          <div className="grid grid-cols-1 sm:grid-cols-3 border-y border-border divide-y sm:divide-y-0 sm:divide-x divide-border">
            {data.calibration_layers.map((layer, i) => (
              <div key={layer.name} className="py-3 sm:px-3 first:sm:pl-0 last:sm:pr-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[11.5px] font-mono font-bold text-muted-foreground bg-secondary rounded-sm px-1.5 py-0.5">
                    {i + 1}
                  </span>
                  <span className="text-xs font-semibold font-mono tracking-[0.01em] text-foreground">
                    {layer.name.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-[12px] text-muted-foreground leading-relaxed">{layer.description}</p>
              </div>
            ))}
          </div>

          {/* Hybrid correction effect: hairline columns */}
          <div>
            <div className="text-[12px] font-semibold tracking-[0.01em] text-muted-foreground mb-2">
              What the correction changes (test split)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-border divide-y divide-border sm:divide-y-0">
              {data.hybrid_vs_blend.map((h) => (
                <div key={`${h.variable}-${h.lead_days}`} className="py-2.5 sm:px-3 border-b border-border">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-mono font-semibold text-foreground">
                      {VAR_SHORT[h.variable]} · day {h.lead_days}
                    </span>
                    <span className="text-[12px] font-mono font-bold text-data-ok-text">
                      −{h.rmse_reduction_pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-[12px] font-mono text-muted-foreground">
                    Blend {h.blend_test_rmse.toFixed(3)} → corrected{' '}
                    <span className="text-foreground font-semibold">{h.hybrid_test_rmse.toFixed(3)}</span>{' '}
                    {VAR_UNIT[h.variable]}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Per-model bias correction diagnostic */}
          <div>
            <div className="text-[12px] font-semibold tracking-[0.01em] text-muted-foreground mb-2">
              How the correction performed on unseen days ({selectedCity})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left pb-2 font-semibold tracking-[0.01em] text-[12px]">Model</th>
                    <th className="text-right pb-2 font-semibold tracking-[0.01em] text-[12px] px-2">Var</th>
                    <th className="text-right pb-2 font-semibold tracking-[0.01em] text-[12px] px-2">Bias raw</th>
                    <th className="text-right pb-2 font-semibold tracking-[0.01em] text-[12px] px-2">Corrected</th>
                    <th className="text-right pb-2 font-semibold tracking-[0.01em] text-[12px] px-2">MAE Δ</th>
                    <th className="text-right pb-2 font-semibold tracking-[0.01em] text-[12px] px-2">Bias cut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => {
                    const maeDelta = r.mae_corrected - r.mae_raw;
                    return (
                      <tr key={`${r.model}-${r.variable}`} className="hover:bg-secondary/40">
                        <td className="py-2 font-semibold text-foreground">
                          <div className="flex items-center gap-1.5">
                            <ModelEmblem method={r.model} size={15} />
                            <span>{MODEL_DISPLAY[r.model] ?? r.model}</span>
                          </div>
                        </td>
                        <td className="py-2 text-right px-2 text-muted-foreground">{VAR_SHORT[r.variable]}</td>
                        <td className="py-2 text-right px-2 text-foreground">{fmt(r.bias_raw)}</td>
                        <td className="py-2 text-right px-2 text-foreground">{fmt(r.bias_corrected)}</td>
                        <td className={`py-2 text-right px-2 ${maeDelta <= 0 ? 'text-data-ok-text' : 'text-warning'}`}>
                          {maeDelta > 0 ? '+' : ''}{maeDelta.toFixed(3)}
                        </td>
                        <td className="py-2 text-right px-2 font-semibold text-foreground">
                          {r.bias_reduction_pct == null ? '—' : `${r.bias_reduction_pct.toFixed(0)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-[12px] text-muted-foreground mt-2 leading-relaxed">
              The correction is fitted on the train split, then applied to unseen test days. A green error
              change means the correction helped. A negative bias cut means it overshot. A dash means the raw bias
              was too small to score, under 0.1 {rows[0]?.variable === 'rainfall' ? 'mm/h' : rows[0]?.variable === 'wind_speed' ? 'km/h' : '°C'}.
            </p>
          </div>
        </div>
      )}
    </Panel>
  );
}
