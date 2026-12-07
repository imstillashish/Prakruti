'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface TimelineStop {
  value: string;
  label: string;
  sublabel?: string;
}

export interface TimelineScrubberProps {
  stops: readonly TimelineStop[];
  value: string;
  onChange: (value: string, index: number) => void;
  ariaLabel?: string;
  className?: string;
}

export function TimelineScrubber({
  stops,
  value,
  onChange,
  ariaLabel = 'Forecast lead time scrubber',
  className,
}: TimelineScrubberProps) {
  const reduce = useReducedMotion();
  const trackRef = React.useRef<HTMLDivElement>(null);
  const draggingRef = React.useRef(false);

  const activeIndex = Math.max(
    0,
    stops.findIndex((stop) => stop.value === value)
  );
  const activeStop = stops[activeIndex];
  const pct = stops.length > 1 ? (activeIndex / (stops.length - 1)) * 100 : 0;

  const commitFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el || stops.length === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (stops.length - 1));
    const target = stops[idx];
    if (target && target.value !== value) {
      onChange(target.value, idx);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    commitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    commitFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (stops.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      nextIdx = Math.min(stops.length - 1, activeIndex + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      nextIdx = Math.max(0, activeIndex - 1);
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = stops.length - 1;
    }

    if (nextIdx !== null && nextIdx !== activeIndex) {
      e.preventDefault();
      onChange(stops[nextIdx].value, nextIdx);
    }
  };

  if (stops.length === 0) return null;

  return (
    <div className={cn('w-full select-none', className)}>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={stops.length - 1}
        aria-valuenow={activeIndex}
        aria-valuetext={activeStop ? `${activeStop.label}${activeStop.sublabel ? ` ${activeStop.sublabel}` : ''}` : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="relative flex min-h-[44px] cursor-pointer items-center px-3 touch-pan-y focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring rounded-md"
      >
        {/* Rail */}
        <div className="relative h-1.5 w-full rounded-full bg-secondary">
          <motion.div
            aria-hidden
            className="absolute inset-y-0 left-0 rounded-full bg-action"
            animate={{ width: `${pct}%` }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }}
          />
        </div>

        {/* Ruler ticks */}
        <div aria-hidden className="pointer-events-none absolute inset-x-3 top-1/2 flex -translate-y-1/2 justify-between">
          {stops.map((stop, idx) => (
            <span
              key={stop.value}
              className={cn(
                'h-3 w-0.5 transition-colors',
                idx <= activeIndex ? 'bg-action' : 'bg-border'
              )}
            />
          ))}
        </div>

        {/* Scrubber thumb */}
        <motion.div
          aria-hidden
          animate={{ left: `calc(${pct}% - ${(pct * 0.24).toFixed(2)}px)` }}
          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }}
          className="pointer-events-none absolute top-1/2 flex h-7 w-6 -translate-y-1/2 items-center justify-center rounded-md border-2 border-action bg-card shadow-xs"
        >
          <span className="h-3 w-0.5 rounded-xs bg-action" />
        </motion.div>
      </div>

      {/* Stop buttons: each satisfies >=44px touch height on mobile */}
      <div className="mt-1 flex items-center justify-between gap-1">
        {stops.map((stop, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={stop.value}
              type="button"
              onClick={() => onChange(stop.value, idx)}
              className={cn(
                'flex min-h-[44px] pointer-fine:min-h-[28px] min-w-[44px] pointer-fine:min-w-0 flex-col items-center justify-center rounded-md px-1.5 font-mono text-[12px] tabular-nums transition-colors touch-manipulation',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                active ? 'font-semibold text-action-hover' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span>{stop.label}</span>
              {stop.sublabel && (
                <span className="text-[11px] font-normal text-muted-foreground">{stop.sublabel}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
