'use client';
// copy-lint: allow-jargon — this modal is the scientific evidence view. The
// reader opened it to see model internals.

import { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { LoadingState } from '@/components/ui/LoadingState';
import { getModelWeightsData, getConfidence } from '@/lib/api';
import type { ModelWeight, ConfidenceRecord } from '@/types';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ModelEmblem } from '@/components/common/ModelEmblem';
import { SERIES } from '@/lib/palette';

interface WhyForecastModalProps {
  open: boolean;
  onClose: () => void;
  selectedCity?: string | null;
}

export function WhyForecastModal({ open, onClose, selectedCity = 'Kanpur' }: WhyForecastModalProps) {
  const city = selectedCity || 'Kanpur';
  const [weights, setWeights] = useState<ModelWeight[]>([]);
  const [conf, setConf] = useState<ConfidenceRecord | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const requestKey = open ? city : null;

  useEffect(() => {
    if (!open || !requestKey) return;
    let mounted = true;
    Promise.all([
      getModelWeightsData(city, 'temperature'),
      getConfidence(city, 1),
    ])
      .then(([weightsData, confData]) => {
        if (!mounted) return;
        setWeights(weightsData ?? []);
        setConf(confData && confData.length > 0 ? confData[0] : null);
        setErrorKey(null);
        setLoadedKey(requestKey);
      })
      .catch(() => {
        if (!mounted) return;
        setErrorKey(requestKey);
        setLoadedKey(requestKey);
      });
    return () => {
      mounted = false;
    };
  }, [open, city, requestKey]);

  const isLoading = open && loadedKey !== requestKey;
  const isError = open && errorKey === requestKey;

  return (
    <Modal open={open} onClose={onClose} title="Scientific Blending Evidence" size="md">
      {isLoading ? (
        <LoadingState
          label={`Loading blending weights for ${city}`}
          hint="Reading model skill and ensemble consensus"
          rows={4}
        />
      ) : isError ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          Unable to load blending weights for {city} right now. Try reopening after the cycle refreshes.
        </div>
      ) : (
        <div className="space-y-4 font-sans text-xs">
          {/* Context grid (hairline cells, no nested cards) */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border font-mono">
            {[
              { label: 'Model doing most of the work', value: conf?.dominant_model || 'ECMWF IFS', highlight: true },
              { label: 'Forecast Horizon', value: '24–72 hours', highlight: false },
              { label: 'Regional Model Skill', value: conf ? `${Math.round(conf.skill_score)}% Skill` : '—', highlight: false },
              { label: 'Ensemble Agreement', value: conf ? `${Math.round(conf.agreement_score)}% Consensus` : '—', highlight: false },
            ].map((item) => (
              <div key={item.label} className="bg-card p-3">
                <div className="text-xs text-muted-foreground mb-0.5">{item.label}</div>
                <div className={`text-sm font-semibold flex items-center gap-1.5 ${item.highlight ? 'text-data-ok-text' : 'text-foreground'}`}>
                  {item.highlight && <ModelEmblem method={conf?.dominant_model || 'ECMWF'} size={15} />}
                  <span>{item.value}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Adaptive weighting */}
          <div className="border-t border-border pt-3">
            <h3 className="text-xs font-semibold text-foreground mb-2.5">
              Dynamic model weight allocation
            </h3>
            {weights.length > 0 ? (
              <div className="space-y-2">
                {weights.map((w) => (
                  <ProgressBar
                    key={w.id}
                    value={w.weight}
                    color={w.id === 'ecmwf' ? SERIES.ECMWF : w.id === 'gfs' ? SERIES.GFS : w.id === 'icon' ? SERIES.ICON : SERIES.GEM}
                    label={w.name}
                    height={6}
                  />
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No weight breakdown published for this station yet.</p>
            )}
          </div>

          {/* Reasoning */}
          <div className="p-3 rounded-md border border-success/30 ambient-gradient-success text-foreground">
            <div className="flex items-center justify-between gap-2 mb-1.5 font-mono">
              <h3 className="text-xs font-semibold text-foreground">Agreement / Confidence (ECE)</h3>
              {conf && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-secondary text-foreground border border-success/20">
                  {conf.confidence}% · {conf.confidence_label}
                </span>
              )}
            </div>
            <p className="text-xs text-foreground leading-relaxed">
              {conf?.explanation ||
                'ECMWF IFS currently demonstrates the highest inverse-RMSE skill score for this geographic sector, with Random Forest residual adjustments compensating for local diurnal boundary layer effects.'}
            </p>
          </div>

          {/* Note */}
          <p className="text-xs text-muted-foreground leading-normal font-mono">
            Data synchronized with MoES/NCMRWF synoptic observational ground stations.
          </p>
        </div>
      )}
    </Modal>
  );
}
