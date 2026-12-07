'use client';

import * as React from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Check, ChevronDown, Search } from '@/components/icons';
import { cn } from '@/lib/utils';

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
  group?: string;
  disabled?: boolean;
}

export interface ComboboxProps {
  options: readonly ComboboxOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  label?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  align?: 'start' | 'center' | 'end';
}

export function Combobox({
  options,
  value,
  onValueChange,
  label,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  emptyMessage = 'No matching options.',
  disabled = false,
  className,
  triggerClassName,
  align = 'start',
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const listboxId = React.useId();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const selectedOption = React.useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.hint && opt.hint.toLowerCase().includes(q)) ||
        (opt.group && opt.group.toLowerCase().includes(q))
    );
  }, [options, query]);

  const grouped = React.useMemo(() => {
    const map = new Map<string, ComboboxOption[]>();
    for (const opt of filtered) {
      const key = opt.group ?? '';
      const list = map.get(key) ?? [];
      list.push(opt);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setQuery('');
      const idx = options.findIndex((opt) => opt.value === value && !opt.disabled);
      setActiveIndex(idx >= 0 ? idx : 0);
    }
  };

  React.useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const selectOption = (opt: ComboboxOption) => {
    if (opt.disabled) return;
    onValueChange?.(opt.value);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filtered.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) selectOption(target);
    }
  };

  const activeOption = filtered[activeIndex];
  const activeOptionId = activeOption ? `${listboxId}-opt-${activeIndex}` : undefined;

  let flatCounter = -1;

  return (
    <div className={cn('inline-block w-full sm:w-auto', className)}>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-label={label ?? placeholder}
            disabled={disabled}
            className={cn(
              'flex min-h-[44px] pointer-fine:min-h-0 pointer-fine:h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-card px-3 text-left text-sm text-foreground transition-colors touch-manipulation',
              'hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              'disabled:cursor-not-allowed disabled:opacity-50',
              triggerClassName
            )}
          >
            <span className={cn('truncate', !selectedOption && 'text-muted-foreground')}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            <ChevronDown size={15} className="shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align={align}
          sideOffset={6}
          className="w-[min(92vw,20rem)] sm:min-w-[var(--radix-popover-trigger-width)] rounded-lg border border-border bg-popover p-1.5 shadow-[var(--shadow-popover)]"
        >
          <div className="relative mb-1.5 border-b border-border pb-1.5">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-[15px] -translate-y-1/2 text-muted-foreground" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              aria-activedescendant={activeOptionId}
              aria-controls={listboxId}
              className="h-9 sm:h-8 w-full rounded-md border border-input bg-background pl-8 pr-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            />
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-label={label ?? placeholder}
            className="max-h-64 overflow-y-auto space-y-1"
          >
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                {emptyMessage}
              </div>
            ) : (
              grouped.map(([groupName, items]) => (
                <div key={groupName || '_ungrouped'}>
                  {groupName && (
                    <div className="px-2.5 pb-1 pt-2 text-[12px] font-medium text-muted-foreground">
                      {groupName}
                    </div>
                  )}
                  {items.map((opt) => {
                    flatCounter += 1;
                    const idx = flatCounter;
                    const isSelected = opt.value === value;
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={opt.value}
                        id={`${listboxId}-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => selectOption(opt)}
                        className={cn(
                          'flex min-h-[44px] pointer-fine:min-h-[34px] w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors touch-manipulation',
                          'disabled:pointer-events-none disabled:opacity-40',
                          isSelected
                            ? 'bg-action-soft text-action-hover font-semibold'
                            : isActive
                              ? 'bg-accent text-foreground'
                              : 'text-foreground hover:bg-accent/60'
                        )}
                      >
                        <span className="min-w-0 truncate">{opt.label}</span>
                        <span className="flex shrink-0 items-center gap-2">
                          {opt.hint && (
                            <span className="font-mono text-[12px] text-muted-foreground">
                              {opt.hint}
                            </span>
                          )}
                          {isSelected && <Check size={14} className="text-action-hover shrink-0" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
