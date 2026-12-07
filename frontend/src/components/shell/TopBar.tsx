'use client';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { Bell, Cpu, HeartPulse, MapPin, RefreshCw, Satellite, Search, Terminal } from '@/components/icons';
import { MorMark } from '@/components/brand/MorMark';
import { BlendingEngineModal } from '@/components/BlendingEngine';
import { AlertDrawer } from '@/components/AlertCenter';
import { CommandSearchDialog, type CommandSearchGroup } from '@/components/ui/command-search';
import { NAV_GROUP_LABELS, NAV_ITEMS } from './NavRail';
import {
  getAlertsData,
  getCityForecastsData,
  getMetadata,
  type MetadataRecord,
} from '@/lib/api';
import type { CityForecast, NavPage } from '@/types';

export interface TopBarProps {
  selectedCity: string | null;
  onSelectCity?: (city: string) => void;
  onNavigate?: (page: NavPage) => void;
}

const API_SEARCH_ITEMS = [
  { method: 'GET', path: '/api/forecast', title: 'Blended Point Forecast' },
  { method: 'GET', path: '/api/decision', title: 'Probabilistic Decision Quantiles' },
  { method: 'GET', path: '/api/confidence', title: 'ECE Confidence & Explainability' },
  { method: 'GET', path: '/api/rpi', title: 'Risk scores per station' },
  { method: 'GET', path: '/api/rpi/map', title: 'Spatial Station GeoJSON' },
  { method: 'GET', path: '/api/weights', title: 'Lead-Aware Model Weights' },
  { method: 'GET', path: '/api/alerts', title: 'Active Severe Alerts' },
  { method: 'GET', path: '/api/health', title: 'Engine Health & Sync' },
  { method: 'POST', path: '/api/models/{model_id}/forecasts', title: 'Bring Your Own Model' },
] as const;

function formatCycleCompact(isoString?: string): string {
  if (!isoString) return 'Cycle unavailable';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Cycle unavailable';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }) + ' IST';
}

export function TopBar({ selectedCity, onSelectCity, onNavigate }: TopBarProps) {
  const [engineOpen, setEngineOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);
  const [now, setNow] = useState('');
  const [cities, setCities] = useState<CityForecast[]>([]);
  const [metadata, setMetadata] = useState<MetadataRecord>({
    last_updated: '',
    cities: 0,
    models: 0,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    const tick = () =>
      setNow(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Kolkata',
        }),
      );
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let mounted = true;
    getAlertsData()
      .then((data) => {
        if (mounted) setAlertCount(data.length);
      })
      .catch(() => {});

    getCityForecastsData()
      .then((data) => {
        if (mounted && data?.length) setCities(data);
      })
      .catch(() => {});

    getMetadata()
      .then((data) => {
        if (mounted && data) {
          setMetadata(data);
          setIsWakingUp(false);
          setIsError(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setIsError(true);
          setIsWakingUp(false);
        }
      });

    const handleStatus = (e: Event) => {
      const detail = (e as CustomEvent<{ wakingUp?: boolean; error?: boolean; connected?: boolean }>).detail;
      if (!mounted || !detail) return;
      if (detail.wakingUp) {
        setIsWakingUp(true);
        setIsError(false);
      } else if (detail.connected) {
        setIsWakingUp(false);
        setIsError(false);
      } else if (detail.error) {
        setIsWakingUp(false);
        setIsError(true);
      }
    };

    window.addEventListener('backend-status', handleStatus);
    return () => {
      mounted = false;
      window.removeEventListener('backend-status', handleStatus);
    };
  }, []);

  // Global Cmd/Ctrl+K and / shortcut to open quick search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
          return;
        }
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close tablet overflow menu on Escape
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const handleManualRefresh = useCallback(() => {
    setIsRefreshing(true);
    setIsError(false);
    getMetadata()
      .then((data) => {
        if (data) {
          setMetadata(data);
          setIsError(false);
          setIsWakingUp(false);
        }
      })
      .catch(() => {
        setIsError(true);
        setIsWakingUp(false);
      })
      .finally(() => {
        setTimeout(() => setIsRefreshing(false), 500);
      });
  }, []);

  const searchGroups = useMemo<CommandSearchGroup[]>(() => {
    const stationItems = cities.map((c) => ({
      id: `station:${c.city}`,
      label: c.city,
      description: c.state,
      shortcut: `${Math.round(c.temperature)}°`,
      keywords: [c.state, c.dominantModel, c.risk],
      icon: <MapPin size={15} />,
      onSelect: () => onSelectCity?.(c.city),
    }));

    const sectionItems = NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      return {
        id: `page:${item.page}`,
        label: item.label,
        description: `${NAV_GROUP_LABELS[item.group]} · ${item.subtitle}`,
        keywords: [item.page, NAV_GROUP_LABELS[item.group]],
        icon: <Icon size={15} />,
        onSelect: () => onNavigate?.(item.page),
      };
    });

    const apiItems = API_SEARCH_ITEMS.map((ep) => ({
      id: `api:${ep.method}:${ep.path}`,
      label: ep.path,
      description: ep.title,
      shortcut: ep.method,
      keywords: ['api', ep.method, ep.title],
      icon: <Terminal size={15} />,
      onSelect: () => onNavigate?.('api'),
    }));

    const groups: CommandSearchGroup[] = [];
    if (stationItems.length > 0) groups.push({ label: 'Stations', items: stationItems });
    groups.push({ label: 'Sections', items: sectionItems });
    groups.push({ label: 'API endpoints', items: apiItems });
    return groups;
  }, [cities, onNavigate, onSelectCity]);

  const cityCount = metadata.cities ?? metadata.city_count ?? 0;
  const modelCount = metadata.models ?? metadata.model_count ?? 0;

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-16 bg-card border-b border-border">
      <div className="h-full flex items-center justify-between gap-3 pl-3 pr-2 sm:pl-6 sm:pr-4">
        {/* Brand lockup + concise live telemetry (integrated from StatusStrip) */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <MorMark className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 text-foreground" label="Prakruti brand mark" />
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="text-[17px] font-semibold tracking-[-0.03em] text-foreground">Prakruti</span>
            <span className="hidden text-sm text-muted-foreground sm:inline" lang="hi">प्रकृति</span>
          </div>

          <span aria-hidden className="hidden lg:block h-5 w-px bg-border ml-1" />
          <div className="hidden lg:flex items-center gap-2 text-[12px] font-mono tabular-nums text-muted-foreground whitespace-nowrap">
            <span>{now ? `${now} IST` : 'IST'}</span>
            <span aria-hidden>·</span>
            {isWakingUp ? (
              <span className="inline-flex items-center gap-1 font-sans font-medium text-warning">
                <Satellite size={13} />
                Connecting
              </span>
            ) : isError ? (
              <span className="font-sans font-medium text-destructive">Standby</span>
            ) : (
              <>
                <span title={formatCycleCompact(metadata.last_updated)}>
                  {cityCount || '—'} stns
                </span>
                <span aria-hidden>·</span>
                <span title={formatCycleCompact(metadata.last_updated)}>
                  {modelCount || '—'} models
                </span>
              </>
            )}
            <button
              type="button"
              onClick={handleManualRefresh}
              aria-label="Refresh forecast metadata"
              title={
                metadata.last_updated
                  ? `Cycle ${formatCycleCompact(metadata.last_updated)} — Refresh`
                  : 'Refresh forecast status'
              }
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <RefreshCw size={13} className={isRefreshing ? 'animate-spin text-action' : ''} />
            </button>
          </div>
        </div>

        {/* Right cluster */}
        <div className="flex items-center gap-1">
          {/* Quick search trigger: compact icon on phone/tablet, labeled Cmd+K pill on desktop */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search stations, sections, and API endpoints"
            title="Search (⌘K or /)"
            className="flex lg:hidden min-h-[44px] min-w-[44px] pointer-fine:min-h-0 pointer-fine:h-9 pointer-fine:w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors touch-manipulation"
          >
            <Search size={17} className="sm:w-4 sm:h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search stations, sections, and API endpoints"
            className="hidden lg:inline-flex h-9 items-center gap-2 rounded-md border border-input bg-background px-2.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors touch-manipulation"
          >
            <Search size={14} className="shrink-0" />
            <span>Search</span>
            <kbd className="rounded-xs border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] leading-none text-muted-foreground">
              ⌘K
            </kbd>
          </button>

          {/* Blending engine: one-tap on phone and desktop */}
          <button
            type="button"
            onClick={() => setEngineOpen(true)}
            className="flex sm:hidden lg:inline-flex min-h-[44px] min-w-[44px] pointer-fine:min-h-0 pointer-fine:h-9 pointer-fine:w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors duration-100 touch-manipulation"
            title="Blending engine status"
            aria-label="Blending engine status"
          >
            <Cpu size={16} className="sm:w-4 sm:h-4" />
          </button>

          {/* Data health: desktop one-tap */}
          <button
            type="button"
            data-nav="data-health"
            className="hidden lg:flex items-center justify-center h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-md transition-colors duration-100 touch-manipulation"
            aria-label="Data and model health"
            title="Data & model health"
          >
            <HeartPulse size={16} />
          </button>

          {/* Tablet overflow: engine + health */}
          <div className="relative hidden sm:block lg:hidden">
            <button
              type="button"
              onClick={() => setMoreOpen((o) => !o)}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              aria-label="More controls"
              title="More controls"
              className="flex h-11 w-11 pointer-fine:h-9 pointer-fine:w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors duration-100 touch-manipulation"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <circle cx="8" cy="3" r="1.5" />
                <circle cx="8" cy="8" r="1.5" />
                <circle cx="8" cy="13" r="1.5" />
              </svg>
            </button>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMoreOpen(false)} aria-hidden="true" />
                <div
                  role="menu"
                  className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-52 rounded-lg border border-border bg-popover p-1 shadow-[var(--shadow-popover)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      setEngineOpen(true);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 text-left text-sm text-foreground hover:bg-secondary"
                  >
                    <Cpu size={15} className="shrink-0 text-muted-foreground" />
                    Blending Engine
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-nav="data-health"
                    onClick={() => setMoreOpen(false)}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-md px-3 text-left text-sm text-foreground hover:bg-secondary"
                  >
                    <HeartPulse size={15} className="shrink-0 text-muted-foreground" />
                    Data &amp; Model Health
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Alert bell */}
          <button
            type="button"
            onClick={() => setAlertOpen(true)}
            className="relative flex items-center justify-center min-h-[44px] min-w-[44px] pointer-fine:min-h-0 pointer-fine:h-9 pointer-fine:w-9 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-md transition-colors duration-100 touch-manipulation"
            aria-label={
              alertCount > 0 ? `Active weather alerts, ${alertCount}` : 'Active weather alerts'
            }
            title="Active weather alerts"
          >
            <Bell size={18} className="sm:w-4 sm:h-4" />
            {alertCount > 0 && (
              <span className="absolute top-1 right-1 sm:top-0 sm:right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold leading-none text-white">
                {alertCount > 99 ? '99+' : alertCount}
              </span>
            )}
          </button>

          {/* Active station chip: tablet & desktop; opens quick station search */}
          {selectedCity && (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={`Active station ${selectedCity}, switch station`}
              title="Switch station (⌘K)"
              className="hidden sm:inline-flex items-center gap-1.5 h-11 pointer-fine:h-9 text-xs font-mono font-semibold tracking-wide text-foreground bg-secondary hover:bg-accent border border-border rounded-md px-2.5 transition-colors touch-manipulation"
            >
              <MapPin size={13} className="text-action shrink-0" />
              <span>{selectedCity.toUpperCase()}</span>
            </button>
          )}
        </div>
      </div>

      <CommandSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        groups={searchGroups}
      />
      <BlendingEngineModal open={engineOpen} onClose={() => setEngineOpen(false)} />
      <AlertDrawer open={alertOpen} onClose={() => setAlertOpen(false)} />
    </header>
  );
}
