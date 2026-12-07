'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ChevronDown, ChevronUp, Search, X } from '@/components/icons';
import { cn } from '@/lib/utils';

export interface CommandSearchItem {
  id: string;
  label: string;
  description?: string;
  shortcut?: string;
  keywords?: string[];
  icon?: React.ReactNode;
  group?: string;
  onSelect?: () => void;
}

export interface CommandSearchGroup {
  label: string;
  items: CommandSearchItem[];
}

export interface CommandSearchProps {
  groups: readonly CommandSearchGroup[];
  query?: string;
  onQueryChange?: (query: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  onSelect?: (item: CommandSearchItem) => void;
  maxHeight?: number;
  autoFocus?: boolean;
  className?: string;
}

const ROW_SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

export function CommandSearch({
  groups,
  query: controlledQuery,
  onQueryChange,
  placeholder = 'Jump to station, section, or API endpoint…',
  emptyMessage = 'No matching stations, sections, or endpoints.',
  onSelect,
  maxHeight = 380,
  autoFocus = true,
  className,
}: CommandSearchProps) {
  const reduce = useReducedMotion();
  const [internalQuery, setInternalQuery] = React.useState('');
  const query = controlledQuery !== undefined ? controlledQuery : internalQuery;
  const setQuery = (next: string) => {
    if (controlledQuery === undefined) setInternalQuery(next);
    onQueryChange?.(next);
  };

  const needle = query.trim().toLowerCase();
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (autoFocus) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [autoFocus]);

  const filteredGroups = React.useMemo(
    () =>
      groups
        .map((group) => ({
          ...group,
          items: needle
            ? group.items.filter((item) => {
                if (item.label.toLowerCase().includes(needle)) return true;
                if (item.description?.toLowerCase().includes(needle)) return true;
                return item.keywords?.some((kw) => kw.toLowerCase().includes(needle)) ?? false;
              })
            : group.items,
        }))
        .filter((group) => group.items.length > 0),
    [groups, needle]
  );

  const flatItems = React.useMemo(
    () => filteredGroups.flatMap((group) => group.items),
    [filteredGroups]
  );

  const [hoveredId, setHoveredId] = React.useState<string | null>(null);
  const visibleIds = React.useMemo(
    () => new Set(flatItems.map((item) => item.id)),
    [flatItems]
  );
  const activeId =
    hoveredId && visibleIds.has(hoveredId) ? hoveredId : flatItems[0]?.id ?? null;

  const rowRefs = React.useRef(new Map<string, HTMLButtonElement>());
  const [pillPos, setPillPos] = React.useState<{ top: number; height: number } | null>(null);

  React.useLayoutEffect(() => {
    const row = activeId ? rowRefs.current.get(activeId) : undefined;
    if (!row) {
      setPillPos(null);
      return;
    }
    const next = { top: row.offsetTop, height: row.offsetHeight };
    setPillPos((prev) =>
      prev && prev.top === next.top && prev.height === next.height ? prev : next
    );
  }, [activeId, filteredGroups]);

  const triggerSelect = (item: CommandSearchItem) => {
    item.onSelect?.();
    onSelect?.(item);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (flatItems.length === 0) return;

    const currentIndex = Math.max(
      0,
      flatItems.findIndex((item) => item.id === activeId)
    );

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = flatItems[(currentIndex + 1) % flatItems.length];
      setHoveredId(next.id);
      rowRefs.current.get(next.id)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = flatItems[(currentIndex - 1 + flatItems.length) % flatItems.length];
      setHoveredId(prev.id);
      rowRefs.current.get(prev.id)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = flatItems[currentIndex] ?? flatItems[0];
      if (selected) triggerSelect(selected);
    }
  };

  const listboxId = React.useId();
  const activeOptionDomId = activeId ? `${listboxId}-${activeId}` : undefined;

  return (
    <div
      onKeyDown={handleKeyDown}
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-lg border border-border bg-card text-foreground shadow-[var(--shadow-popover)]',
        className
      )}
    >
      <div className="flex min-h-[48px] items-center gap-2.5 border-b border-border px-3.5">
        <Search size={16} className="shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          role="combobox"
          aria-expanded="true"
          aria-controls={listboxId}
          aria-activedescendant={activeOptionDomId}
          aria-label={placeholder}
          className="h-11 sm:h-10 min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="flex min-h-[44px] min-w-[44px] pointer-fine:min-h-0 pointer-fine:h-7 pointer-fine:w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div
        id={listboxId}
        role="listbox"
        aria-label="Command search results"
        className="relative overflow-y-auto overflow-x-hidden p-1.5"
        style={{ maxHeight }}
        onMouseLeave={() => setHoveredId(null)}
      >
        {pillPos && (
          <motion.span
            aria-hidden
            initial={false}
            animate={{ y: pillPos.top, height: pillPos.height, opacity: 1 }}
            transition={reduce ? { duration: 0 } : ROW_SPRING}
            className="pointer-events-none absolute inset-x-1.5 top-0 rounded-md bg-action-soft"
          />
        )}

        {filteredGroups.map((group) => (
          <div key={group.label} className="pb-1">
            <p className="px-2.5 pb-1 pt-2.5 text-[12px] font-medium text-muted-foreground">
              {group.label}
            </p>
            {group.items.map((item) => {
              const active = item.id === activeId;
              return (
                <button
                  key={item.id}
                  id={`${listboxId}-${item.id}`}
                  ref={(el) => {
                    if (el) rowRefs.current.set(item.id, el);
                    else rowRefs.current.delete(item.id);
                  }}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => triggerSelect(item)}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onFocus={() => setHoveredId(item.id)}
                  className={cn(
                    'relative z-10 flex min-h-[44px] pointer-fine:min-h-[38px] w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left transition-colors touch-manipulation',
                    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
                    active ? 'text-action-hover' : 'text-foreground'
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className={cn('shrink-0', active ? 'text-action-hover' : 'text-muted-foreground')}>
                      {item.icon ?? <ArrowRight size={15} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        <Highlighted label={item.label} needle={needle} />
                      </span>
                      {item.description && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.description}
                        </span>
                      )}
                    </span>
                  </span>
                  {item.shortcut && (
                    <span className="shrink-0 font-mono text-[12px] text-muted-foreground">
                      {item.shortcut}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}

        {filteredGroups.length === 0 && (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            {emptyMessage}
          </div>
        )}
      </div>

      <div className="hidden sm:flex items-center justify-between border-t border-border bg-muted px-3.5 py-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <kbd className="inline-flex h-5 w-5 items-center justify-center rounded-xs border border-border bg-card">
              <ChevronUp size={12} />
            </kbd>
            <kbd className="inline-flex h-5 w-5 items-center justify-center rounded-xs border border-border bg-card">
              <ChevronDown size={12} />
            </kbd>
            <span className="ml-0.5">Navigate</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="inline-flex h-5 items-center justify-center rounded-xs border border-border bg-card px-1.5 font-mono text-[11px]">
              Enter
            </kbd>
            <span>Open</span>
          </span>
        </div>
        <span className="font-mono text-[11.5px]">Esc to close</span>
      </div>
    </div>
  );
}

function Highlighted({ label, needle }: { label: string; needle: string }) {
  if (!needle) return <>{label}</>;
  const start = label.toLowerCase().indexOf(needle);
  if (start === -1) return <>{label}</>;
  const end = start + needle.length;
  return (
    <>
      {label.slice(0, start)}
      <span className="rounded-xs bg-action-soft text-action-hover underline decoration-action/40 underline-offset-2">
        {label.slice(start, end)}
      </span>
      {label.slice(end)}
    </>
  );
}

export interface CommandSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly CommandSearchGroup[];
  placeholder?: string;
  emptyMessage?: string;
  onSelect?: (item: CommandSearchItem) => void;
}

export function CommandSearchDialog({
  open,
  onOpenChange,
  groups,
  placeholder,
  emptyMessage,
  onSelect,
}: CommandSearchDialogProps) {
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  React.useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
      onClick={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
      className="modal-backdrop fixed inset-0 z-50 flex items-start justify-center px-3 pt-[10vh] sm:pt-[14vh] pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="w-full max-w-lg animate-fade-in">
        <CommandSearch
          groups={groups}
          placeholder={placeholder}
          emptyMessage={emptyMessage}
          onSelect={(item) => {
            onSelect?.(item);
            onOpenChange(false);
          }}
        />
      </div>
    </div>,
    document.body
  );
}
