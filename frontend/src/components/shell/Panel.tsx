'use client';
import { useId, useState } from 'react';
import { ChevronDown } from '@/components/icons';
import { Explain } from '@/components/explain/Explain';
import type { GlossaryKey } from '@/components/explain/glossary';
import { cn } from '@/lib/utils';

export interface PanelProps {
  title: string;
  subtitle?: string;
  term?: GlossaryKey;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  collapsibleOnPhone?: boolean;
  collapsibleOnTablet?: boolean;
}

export function Panel({
  title,
  subtitle,
  term,
  actions,
  children,
  className,
  bodyClassName,
  collapsibleOnPhone,
  collapsibleOnTablet,
}: PanelProps) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const collapsible = collapsibleOnPhone || collapsibleOnTablet;
  const collapsed = collapsible && !open;
  // Literal class strings on purpose — Tailwind cannot see interpolated names.
  const toggleVisibility = collapsibleOnTablet ? 'lg:hidden' : 'sm:hidden';
  const bodyVisibility = collapsibleOnTablet ? 'lg:block' : 'sm:block';

  return (
    <section className={cn('rounded-lg border border-border bg-card', className)}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-4 py-3">
        <div className="min-w-0 max-w-full basis-full sm:basis-0 sm:flex-1">
          <h2 className="flex items-start gap-1.5 text-sm font-semibold text-foreground">
            <span className="min-w-0">{title}</span>
            {term && <Explain term={term} />}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex flex-shrink-0 items-center gap-1.5 max-w-full overflow-x-auto [scrollbar-width:none]">
          {actions}
          {collapsible && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls={bodyId}
              aria-label={`${open ? 'Hide' : 'Show'} ${title} details`}
              className={cn(
                toggleVisibility,
                'flex h-11 items-center justify-center gap-1.5 rounded-md px-2 text-muted-foreground hover:text-foreground active:scale-95 transition-all touch-manipulation'
              )}
            >
              <span className="text-[12px] font-semibold">Details</span>
              <ChevronDown size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </header>
      <div id={bodyId} className={cn(bodyClassName ?? 'p-4', collapsed && `hidden ${bodyVisibility}`)}>
        {children}
      </div>
    </section>
  );
}
