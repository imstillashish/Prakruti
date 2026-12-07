'use client';
import { useState, useMemo, useEffect } from 'react';
import { MapPin, ChevronDown, Check, Search, X } from '@/components/icons';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { getCityForecastsData } from '@/lib/api';
import type { CityForecast } from '@/types';

export interface PhoneStationPickerProps {
  selectedCity?: string | null;
  onSelectCity?: (city: string) => void;
}

/**
 * The phone's station switcher, pinned to the mobile bottom bar and opening
 * a Vaul bottom sheet with live city/state search and >=44px touch rows.
 */
export function PhoneStationPicker({
  selectedCity,
  onSelectCity,
}: PhoneStationPickerProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cities, setCities] = useState<CityForecast[]>([]);

  const city = selectedCity || 'Kanpur';

  useEffect(() => {
    let mounted = true;
    getCityForecastsData()
      .then((data) => {
        if (mounted && data && data.length > 0) setCities(data);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const filteredCities = useMemo(() => {
    if (!searchQuery.trim()) return cities;
    const q = searchQuery.toLowerCase();
    return cities.filter(
      (c) => c.city.toLowerCase().includes(q) || c.state.toLowerCase().includes(q),
    );
  }, [cities, searchQuery]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setSearchQuery('');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-secondary px-2.5 text-xs font-semibold text-foreground transition-transform hover:bg-accent active:scale-[0.98] font-mono touch-manipulation"
        aria-label={`Select station, currently ${city}`}
      >
        <MapPin size={14} className="shrink-0 text-action" />
        <span className="truncate max-w-[68px] min-[360px]:max-w-[96px]">{city.toUpperCase()}</span>
        <ChevronDown size={13} className="shrink-0 text-muted-foreground" />
      </button>

      <Drawer open={open} onOpenChange={handleOpenChange}>
        <DrawerContent>
          <DrawerHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <DrawerTitle>Select station</DrawerTitle>
              <DrawerDescription>
                {cities.length > 0 ? `${cities.length} monitored Indian stations` : 'Monitored Indian stations'}
              </DrawerDescription>
            </div>
            <DrawerClose asChild>
              <button
                type="button"
                aria-label="Close station picker"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground touch-manipulation"
              >
                <X size={18} />
              </button>
            </DrawerClose>
          </DrawerHeader>

          <div className="px-4 pt-3 pb-2 space-y-3">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by city or state..."
                aria-label="Search station by city or state"
                className="h-11 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
              />
            </div>

            <div className="max-h-[50dvh] overflow-y-auto divide-y divide-border/60">
              {filteredCities.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No matching stations found.
                </div>
              ) : (
                filteredCities.map((item) => {
                  const isSelected = item.city.toLowerCase() === city.toLowerCase();
                  return (
                    <button
                      key={item.city}
                      type="button"
                      onClick={() => {
                        onSelectCity?.(item.city);
                        handleOpenChange(false);
                      }}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors touch-manipulation ${
                        isSelected
                          ? 'bg-action-soft text-action-hover font-semibold'
                          : 'text-foreground hover:bg-accent'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm">{item.city}</div>
                        <div className="truncate text-xs font-normal text-muted-foreground">{item.state}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {Math.round(item.temperature)}°
                        </span>
                        {isSelected && <Check size={16} className="text-action-hover shrink-0" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
