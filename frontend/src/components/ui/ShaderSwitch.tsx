'use client';

import { forwardRef, useState } from 'react';
import * as SwitchPrimitives from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';
import { BORDER, COLORWAY_DEEP } from '@/lib/palette';
import type { ShaderVariant } from '@/components/ui/ShaderButton';

export interface ShaderSwitchProps
  extends React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root> {
  size?: 'sm' | 'md';
  variant?: ShaderVariant;
}

const VARIANTS: Record<ShaderVariant, { focusOutline: string }> = {
  ocean: { focusOutline: 'focus-visible:outline-action' },
  emerald: { focusOutline: 'focus-visible:outline-success' },
  amber: { focusOutline: 'focus-visible:outline-warning' },
  destructive: { focusOutline: 'focus-visible:outline-destructive' },
  neutral: { focusOutline: 'focus-visible:outline-foreground' },
  rain: { focusOutline: 'focus-visible:outline-data-rain' },
};

export const ShaderSwitch = forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  ShaderSwitchProps
>(({ className, size = 'md', variant = 'ocean', checked, defaultChecked, onCheckedChange, disabled, ...props }, ref) => {
  const [internalChecked, setInternalChecked] = useState(defaultChecked ?? false);
  const isChecked = checked !== undefined ? checked : internalChecked;

  const v = VARIANTS[variant] || VARIANTS.ocean;

  const handleCheckedChange = (state: boolean) => {
    if (checked === undefined) {
      setInternalChecked(state);
    }
    onCheckedChange?.(state);
  };

  return (
    <SwitchPrimitives.Root
      {...props}
      ref={ref}
      disabled={disabled}
      checked={isChecked}
      onCheckedChange={handleCheckedChange}
      className={cn(
        'relative inline-flex shrink-0 cursor-pointer items-center rounded-full border border-border/80 transition-colors overflow-hidden',
        'focus-visible:outline-2 focus-visible:outline-offset-2',
        v.focusOutline,
        'disabled:cursor-not-allowed disabled:opacity-50',
        size === 'md' ? 'h-7 w-12' : 'h-5 w-9',
        className
      )}
    >
      <span
        aria-hidden
        className="absolute inset-0 z-0 transition-colors duration-200"
        style={{ backgroundColor: isChecked ? COLORWAY_DEEP[variant] : BORDER.strong }}
      />

      <SwitchPrimitives.Thumb
        className={cn(
          'pointer-events-none block rounded-full bg-white shadow-md ring-0 transition-transform duration-200 relative z-10',
          size === 'md'
            ? 'h-5 w-5 data-[state=checked]:translate-x-[22px] data-[state=unchecked]:translate-x-[2px]'
            : 'h-3.5 w-3.5 data-[state=checked]:translate-x-[17px] data-[state=unchecked]:translate-x-[2px]'
        )}
      />
    </SwitchPrimitives.Root>
  );
});

ShaderSwitch.displayName = 'ShaderSwitch';
