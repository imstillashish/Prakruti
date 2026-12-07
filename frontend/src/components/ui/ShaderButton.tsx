'use client';
/**
 * Action button with a flat semantic fill. The old version mounted a WebGL
 * shader canvas per visible button; on a research console that read as
 * decoration and cost a GPU context, so the fill is now a solid colour that
 * carries the same meaning: ocean acts, emerald verifies, amber dispatches.
 */
import { cn } from '@/lib/utils';
import { COLORWAY_DEEP } from '@/lib/palette';

export type ShaderVariant = 'ocean' | 'emerald' | 'amber' | 'destructive' | 'neutral' | 'rain';

export interface ShaderButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'sm' | 'md' | 'lg';
  variant?: ShaderVariant;
}

const SIZES = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

const VARIANTS: Record<ShaderVariant, { focusOutline: string }> = {
  ocean: { focusOutline: 'focus-visible:outline-action' },
  emerald: { focusOutline: 'focus-visible:outline-success' },
  amber: { focusOutline: 'focus-visible:outline-warning' },
  destructive: { focusOutline: 'focus-visible:outline-destructive' },
  neutral: { focusOutline: 'focus-visible:outline-foreground' },
  rain: { focusOutline: 'focus-visible:outline-data-rain' },
};

export function ShaderButton({
  className,
  children,
  size = 'md',
  variant = 'ocean',
  ...props
}: ShaderButtonProps) {
  const v = VARIANTS[variant] || VARIANTS.ocean;

  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-md font-semibold text-white',
        'transition-[filter] duration-100 hover:brightness-110 active:translate-y-px',
        'focus-visible:outline-2 focus-visible:outline-offset-2',
        v.focusOutline,
        'disabled:pointer-events-none disabled:opacity-50',
        SIZES[size],
        className
      )}
      style={{ backgroundColor: COLORWAY_DEEP[variant] }}
    >
      <span className="inline-flex items-center gap-2">{children}</span>
    </button>
  );
}
