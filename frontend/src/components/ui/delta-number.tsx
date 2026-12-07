'use client';

import * as React from 'react';
import { useReducedMotion } from 'motion/react';
import { ChevronDown, ChevronUp } from '@/components/icons';
import { cn } from '@/lib/utils';

export interface DeltaNumberProps {
  value: number | null | undefined;
  previousValue?: number | null;
  label?: string;
  unit?: string;
  decimals?: number;
  format?: (value: number) => string;
  goodDirection?: 'up' | 'down' | 'neutral';
  showDelta?: boolean;
  deltaUnit?: string;
  nullFallback?: string;
  className?: string;
  valueClassName?: string;
}

export function DeltaNumber({
  value,
  previousValue,
  label,
  unit,
  decimals = 1,
  format,
  goodDirection = 'neutral',
  showDelta = true,
  deltaUnit,
  nullFallback = '—',
  className,
  valueClassName,
}: DeltaNumberProps) {
  const reduce = useReducedMotion();
  const [displayValue, setDisplayValue] = React.useState<number | null | undefined>(value);
  const currentRef = React.useRef<number | null | undefined>(value);
  const isFirstRender = React.useRef(true);

  React.useEffect(() => {
    // Initial render shows real telemetry immediately — never starts at 0.
    if (isFirstRender.current) {
      isFirstRender.current = false;
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    if (value == null || currentRef.current == null || reduce) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const from = currentRef.current;
    const to = value;
    if (from === to) return;

    let raf = 0;
    const duration = 220;
    const started = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (to - from) * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        raf = requestAnimationFrame(step);
      } else {
        currentRef.current = to;
        setDisplayValue(to);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);

  const formattedValue = React.useMemo(() => {
    if (displayValue == null || !Number.isFinite(displayValue)) return nullFallback;
    if (format) return format(displayValue);
    return decimals === 0 ? `${Math.round(displayValue)}` : displayValue.toFixed(decimals);
  }, [displayValue, decimals, format, nullFallback]);

  const delta =
    value != null && previousValue != null && Number.isFinite(value - previousValue)
      ? value - previousValue
      : null;

  const hasMeaningfulDelta = delta !== null && Math.abs(delta) >= Math.pow(10, -decimals) / 2;

  const deltaToneClass = React.useMemo(() => {
    if (!hasMeaningfulDelta || delta === null) return '';
    if (goodDirection === 'neutral') {
      return 'border-border bg-secondary text-muted-foreground';
    }
    const improved = (goodDirection === 'up' && delta > 0) || (goodDirection === 'down' && delta < 0);
    return improved
      ? 'border-success/20 bg-success/10 text-data-ok-text'
      : 'border-destructive/20 bg-destructive/10 text-destructive';
  }, [delta, goodDirection, hasMeaningfulDelta]);

  const formattedDelta = React.useMemo(() => {
    if (delta === null) return '';
    const abs = decimals === 0 ? `${Math.round(Math.abs(delta))}` : Math.abs(delta).toFixed(decimals);
    return `${delta > 0 ? '+' : '−'}${abs}${deltaUnit ?? unit ?? ''}`;
  }, [delta, decimals, deltaUnit, unit]);

  return (
    <span className={cn('inline-flex flex-col gap-1', className)} aria-live="polite">
      {label && <span className="text-xs font-medium text-muted-foreground">{label}</span>}
      <span className="inline-flex flex-wrap items-baseline gap-2">
        <span className={cn('font-mono tabular-nums text-foreground', valueClassName)}>
          {formattedValue}
          {value != null && unit ? (
            <span className="ml-0.5 text-[0.72em] font-normal text-muted-foreground">{unit}</span>
          ) : null}
        </span>

        {showDelta && hasMeaningfulDelta && delta !== null && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums leading-none',
              deltaToneClass
            )}
          >
            {delta > 0 ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            {formattedDelta}
          </span>
        )}
      </span>
    </span>
  );
}
