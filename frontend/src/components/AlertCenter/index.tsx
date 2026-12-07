'use client';
import { useState, useEffect, useMemo } from 'react';
import { AlertTriangle, MapPin, RotateCcw, CheckCircle2, ChevronDown, X } from '@/components/icons';
import { getAlertsData, getAlertState } from '@/lib/api';
import { useMediaQuery } from '@/lib/useMediaQuery';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import type { Alert } from '@/types';

interface AlertDrawerProps {
  open: boolean;
  onClose: () => void;
}

type SeverityFilter = 'all' | 'danger' | 'warning';

export function AlertDrawer({ open, onClose }: AlertDrawerProps) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [selectedState, setSelectedState] = useState<string>('all');
  const isTabletUp = useMediaQuery('(min-width: 640px)');

  useEffect(() => {
    let mounted = true;
    getAlertsData()
      .then((data) => {
        if (mounted) {
          setAlerts(data);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setIsError(true);
          setIsLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const redCount = useMemo(() => alerts.filter((a) => a.type === 'danger').length, [alerts]);
  const orangeCount = useMemo(() => alerts.filter((a) => a.type === 'warning').length, [alerts]);

  const uniqueStates = useMemo(() => {
    const map = new Map<string, number>();
    alerts.forEach((a) => {
      const st = a.state || getAlertState(a.location);
      if (st && st !== 'Other') {
        map.set(st, (map.get(st) || 0) + 1);
      }
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (severityFilter !== 'all' && a.type !== severityFilter) {
        return false;
      }
      if (selectedState !== 'all') {
        const st = a.state || getAlertState(a.location);
        if (st !== selectedState) {
          return false;
        }
      }
      return true;
    });
  }, [alerts, severityFilter, selectedState]);

  const direction = isTabletUp === true ? 'right' : 'bottom';

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      direction={direction}
    >
      <DrawerContent
        className={
          direction === 'right'
            ? 'w-full sm:max-w-md h-full flex flex-col'
            : 'max-h-[85dvh] flex flex-col pb-[max(0.75rem,env(safe-area-inset-bottom))]'
        }
      >
        <DrawerHeader className="flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 shrink-0 text-destructive" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <DrawerTitle className="tracking-tight">Alert Center</DrawerTitle>
                <span className="text-[12px] font-mono font-semibold px-1.5 py-0.5 rounded-full bg-secondary border border-border text-muted-foreground">
                  {alerts.length} total
                </span>
              </div>
              <DrawerDescription className="text-[12px] truncate">
                Active hazard advisories from IMD and NCMRWF bulletins
              </DrawerDescription>
            </div>
          </div>
          <DrawerClose asChild>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 min-h-[44px] min-w-[44px] pointer-fine:min-h-[36px] pointer-fine:min-w-[36px] flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors touch-manipulation"
              aria-label="Close alert center"
            >
              <X size={16} />
            </button>
          </DrawerClose>
        </DrawerHeader>

        {/* Filter Toolbar */}
        <div className="px-4 py-3 border-b border-border space-y-2.5 shrink-0">
          {/* Severity Filter Tabs */}
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-secondary border border-border">
            <button
              type="button"
              onClick={() => setSeverityFilter('all')}
              className={`flex-1 min-h-[44px] pointer-fine:min-h-[36px] px-2 rounded-sm text-xs font-mono transition-colors flex items-center justify-center gap-1.5 touch-manipulation ${
                severityFilter === 'all'
                  ? 'bg-card text-foreground font-semibold shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span>All</span>
              <span className="text-[12px] px-1 rounded-sm bg-secondary font-mono">{alerts.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setSeverityFilter('danger')}
              className={`flex-1 min-h-[44px] pointer-fine:min-h-[36px] px-2 rounded-sm text-xs font-mono transition-colors flex items-center justify-center gap-1.5 touch-manipulation ${
                severityFilter === 'danger'
                  ? 'bg-destructive text-white font-semibold'
                  : 'text-destructive hover:bg-destructive/10'
              }`}
            >
              <AlertTriangle size={12} className={`shrink-0 ${severityFilter === 'danger' ? 'text-white' : 'text-destructive'}`} />
              <span>Red</span>
              <span className="text-[12px] px-1 rounded-sm font-mono">{redCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setSeverityFilter('warning')}
              className={`flex-1 min-h-[44px] pointer-fine:min-h-[36px] px-2 rounded-sm text-xs font-mono transition-colors flex items-center justify-center gap-1.5 touch-manipulation ${
                severityFilter === 'warning'
                  ? 'bg-warning text-white font-semibold'
                  : 'text-warning hover:bg-warning/10'
              }`}
            >
              <AlertTriangle size={12} className={`shrink-0 ${severityFilter === 'warning' ? 'text-white' : 'text-warning'}`} />
              <span>Orange</span>
              <span className="text-[12px] px-1 rounded-sm font-mono">{orangeCount}</span>
            </button>
          </div>

          {/* Statewise Dropdown Filter */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-muted-foreground">
                <MapPin size={12} />
              </div>
              <select
                aria-label="Filter alerts by state"
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                className="w-full min-h-[44px] pointer-fine:min-h-[36px] text-xs font-mono pl-7 pr-7 py-1.5 rounded-md bg-card border border-border text-foreground focus:outline-none focus:border-action cursor-pointer appearance-none"
              >
                <option value="all">All States ({alerts.length})</option>
                {uniqueStates.map(([st, count]) => (
                  <option key={st} value={st}>
                    {st} ({count})
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none text-muted-foreground">
                <ChevronDown size={12} />
              </div>
            </div>

            {(severityFilter !== 'all' || selectedState !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSeverityFilter('all');
                  setSelectedState('all');
                }}
                className="min-h-[44px] pointer-fine:min-h-[36px] px-3 rounded-md border border-border bg-secondary hover:bg-accent text-muted-foreground hover:text-foreground text-xs font-mono flex items-center gap-1 transition-colors touch-manipulation"
                title="Reset filters"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Alerts List */}
        <div className="flex-1 overflow-y-auto px-4 divide-y divide-border">
          {isLoading ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              Loading hazard advisories…
            </div>
          ) : isError ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              Unable to reach the alert bulletin feed right now.
            </div>
          ) : filteredAlerts.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-success" />
              <h4 className="text-sm font-semibold text-foreground">No alerts right now</h4>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs mx-auto">
                No active hazard advisories match the current filter selection.
              </p>
            </div>
          ) : (
            filteredAlerts.map((alert) => {
              const isRed = alert.type === 'danger';

              return (
                <div key={alert.id} className="py-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      size={13}
                      className={`shrink-0 mt-0.5 ${isRed ? 'text-destructive' : 'text-warning'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-foreground truncate">{alert.title}</div>
                        <span
                          className={`text-[12px] font-mono font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                            isRed
                              ? 'bg-destructive/10 text-destructive border-destructive/20'
                              : 'bg-warning/10 text-warning border-warning/20'
                          }`}
                        >
                          {isRed ? 'Red alert' : 'Orange alert'}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                        <MapPin size={11} className="shrink-0" />
                        <span className="truncate">{alert.location}</span>
                      </div>
                      <div className="flex items-center justify-between mt-1.5 font-mono text-[12px]">
                        <span className="text-muted-foreground">{alert.window}</span>
                        <span className="font-semibold text-foreground">{alert.timestamp}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <DrawerFooter className="py-2.5 bg-secondary/40">
          <p className="text-[12px] text-muted-foreground text-center">
            Cross-checked against official government weather bulletins.
          </p>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
