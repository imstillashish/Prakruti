'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface AnimatedTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface AnimatedTabsProps<T extends string = string> {
  tabs: readonly AnimatedTabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  layoutId: string;
  variant?: 'segment' | 'underline' | 'pill';
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

export function AnimatedTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  layoutId,
  variant = 'segment',
  size = 'md',
  ariaLabel = 'Tabs',
  className,
}: AnimatedTabsProps<T>) {
  const reduce = useReducedMotion();
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabledIndices = tabs
      .map((tab, idx) => (tab.disabled ? -1 : idx))
      .filter((idx) => idx !== -1);
    if (enabledIndices.length === 0) return;

    const currentPos = enabledIndices.indexOf(index);
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = enabledIndices[(currentPos + 1) % enabledIndices.length];
    } else if (event.key === 'ArrowLeft') {
      nextIndex = enabledIndices[(currentPos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === 'Home') {
      nextIndex = enabledIndices[0];
    } else if (event.key === 'End') {
      nextIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const target = tabs[nextIndex];
      if (target) {
        onChange(target.id);
        tabRefs.current[nextIndex]?.focus();
      }
    }
  };

  const isUnderline = variant === 'underline';
  const heightClass = size === 'sm' ? 'min-h-[44px] min-w-[44px] pointer-fine:min-h-[32px] pointer-fine:min-w-0 px-2.5 text-xs' : 'min-h-[44px] min-w-[44px] pointer-fine:min-h-[36px] pointer-fine:min-w-0 px-3 text-[13px]';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex max-w-full items-center overflow-x-auto [scrollbar-width:none]',
        isUnderline
          ? 'gap-1 border-b border-border'
          : 'gap-1 rounded-md border border-border bg-muted p-1',
        className
      )}
    >
      {tabs.map((tab, index) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              'relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm font-medium transition-colors duration-100 touch-manipulation',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              'disabled:pointer-events-none disabled:opacity-40',
              heightClass,
              isUnderline && 'rounded-none pb-2',
              active
                ? isUnderline
                  ? 'text-action-hover font-semibold'
                  : 'text-action-hover font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                aria-hidden
                transition={
                  reduce
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 460, damping: 36, bounce: 0.05 }
                }
                className={cn(
                  'pointer-events-none absolute',
                  isUnderline
                    ? 'inset-x-1 -bottom-px h-0.5 bg-action'
                    : 'inset-0 rounded-sm border border-action/20 bg-action-soft'
                )}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.icon}
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
