'use client';
import { Fragment, useState, type ReactNode } from 'react';
import { NAV_GROUP_LABELS, NAV_ITEMS } from './NavRail';
import { LayoutSidebarCollapse, X } from '@/components/icons';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import type { NavPage } from '@/types';

export interface NavRailProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  /** Pinned to the right edge of the phone strip. */
  mobileTrailing?: ReactNode;
}

export function NavRail({
  currentPage,
  onNavigate,
  expanded,
  onToggleExpanded,
  mobileTrailing,
}: NavRailProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const primaryMobilePages = new Set<NavPage>(['overview', 'forecast', 'extreme-weather', 'rpi']);
  const primaryItems = NAV_ITEMS.filter((item) => primaryMobilePages.has(item.page));
  const secondaryItems = NAV_ITEMS.filter((item) => !primaryMobilePages.has(item.page));

  return (
    <>
      {/* Desktop: collapsible rail (>1024px) */}
      <nav
        id="desktop-sections"
        aria-label="Desktop Sections"
        className="hidden lg:flex fixed left-0 top-16 bottom-0 z-30 w-[var(--rail-w)] flex-col gap-0.5 px-2 pt-3 pb-3 border-r border-border bg-background overflow-y-auto overflow-x-hidden select-none transition-[width] duration-200 ease-out motion-reduce:transition-none"
      >
        {NAV_ITEMS.map((item, index) => {
          const Icon = item.icon;
          const active = currentPage === item.page;
          const groupStart = index === 0 || item.group !== NAV_ITEMS[index - 1].group;
          return (
            <Fragment key={item.page}>
              {groupStart && (
                <div className={`px-3 pb-1.5 pt-4 text-[12px] font-medium text-muted-foreground ${expanded ? 'block' : 'hidden'}`}>
                  {NAV_GROUP_LABELS[item.group]}
                </div>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.page)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center rounded-md py-2.5 transition-colors duration-100 touch-manipulation ${
                      expanded ? 'gap-3 px-3 text-left' : 'justify-center'
                    } ${
                      active
                        ? 'gradient-on-active font-semibold'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                    }`}
                  >
                    <Icon size={expanded ? 18 : 20} className="shrink-0" />
                    <span
                      className={`overflow-hidden whitespace-nowrap text-[13px] transition-opacity duration-150 motion-reduce:transition-none ${
                        expanded ? 'flex-1 opacity-100 delay-75' : 'w-0 opacity-0'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                </TooltipTrigger>
                {!expanded && (
                  <TooltipContent side="right" sideOffset={10} className="max-w-64">
                    <span className="block text-xs font-semibold">{item.label}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
                      {item.subtitle}
                    </span>
                  </TooltipContent>
                )}
              </Tooltip>
            </Fragment>
          );
        })}

        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          aria-controls="desktop-sections"
          aria-label={expanded ? 'Collapse navigation' : 'Expand navigation'}
          title={expanded ? 'Collapse navigation' : 'Expand navigation'}
          className={`mt-auto flex w-full items-center rounded-md py-2.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors duration-100 touch-manipulation ${
            expanded ? 'gap-3 px-3' : 'justify-center'
          }`}
        >
          <LayoutSidebarCollapse
            size={18}
            expanded={expanded}
            className="shrink-0"
          />
          <span
            className={`overflow-hidden whitespace-nowrap text-xs transition-opacity duration-150 motion-reduce:transition-none ${
              expanded ? 'opacity-100 delay-75' : 'w-0 opacity-0'
            }`}
          >
            Collapse
          </span>
        </button>
      </nav>

      {/* Tablet: compact 64px icon-only rail with 48px touch targets (640px-1024px) */}
      <nav
        aria-label="Tablet Sections"
        className="hidden sm:flex lg:hidden fixed left-0 top-16 bottom-0 z-30 w-16 flex-col items-center gap-1.5 px-2 pt-3 border-r border-border bg-background overflow-y-auto overflow-x-hidden select-none"
      >
        {NAV_ITEMS.map((item, index) => {
          const Icon = item.icon;
          const active = currentPage === item.page;
          return (
            <Fragment key={item.page}>
              {index > 0 && (index === 4 || index === 7) && <div aria-hidden className="my-1.5 h-px w-8 bg-border" />}
              <button
                type="button"
                onClick={() => onNavigate(item.page)}
                title={`${item.label} — ${item.subtitle}`}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`flex h-12 w-12 items-center justify-center rounded-md transition-colors duration-100 touch-manipulation ${
                  active
                    ? 'gradient-on-active'
                    : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2.2 : 1.75} />
              </button>
            </Fragment>
          );
        })}
      </nav>

      {/* Mobile: phone bottom navigation bar (<640px) in the thumb zone */}
      <nav
        aria-label="Mobile Sections"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 flex items-stretch gap-1.5 border-t border-border bg-card px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto [scrollbar-width:none] [-webkit-overflow-scrolling:touch]">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.page;
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onNavigate(item.page);
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] flex-shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-[13px] transition-colors duration-100 touch-manipulation ${
                  active
                    ? 'gradient-on-active font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon size={14} strokeWidth={active ? 2 : 1.75} />
                {item.mobileLabel}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md px-3 text-[13px] font-medium transition-colors touch-manipulation ${
            moreOpen || secondaryItems.some((item) => item.page === currentPage)
              ? 'gradient-on-active font-semibold'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          More
        </button>

        {mobileTrailing ? (
          <div className="flex shrink-0 items-stretch">{mobileTrailing}</div>
        ) : null}
      </nav>

      {/* Mobile bottom sheet for Understand + System sections */}
      <Drawer open={moreOpen} onOpenChange={setMoreOpen}>
        <DrawerContent className="sm:hidden">
          <DrawerHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <DrawerTitle>All sections</DrawerTitle>
              <DrawerDescription>Model verification, data health, and API tools</DrawerDescription>
            </div>
            <DrawerClose asChild>
              <button
                type="button"
                aria-label="Close sections menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground touch-manipulation"
              >
                <X size={18} />
              </button>
            </DrawerClose>
          </DrawerHeader>
          <nav aria-label="More sections" className="max-h-[60dvh] overflow-y-auto px-4 py-3 space-y-4">
            {(['trust', 'build'] as const).map((group) => (
              <div key={group} className="space-y-1">
                <p className="px-2 text-[12px] font-medium text-muted-foreground">
                  {NAV_GROUP_LABELS[group]}
                </p>
                {secondaryItems
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = currentPage === item.page;
                    return (
                      <button
                        key={item.page}
                        type="button"
                        onClick={() => {
                          setMoreOpen(false);
                          onNavigate(item.page);
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-[44px] w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors touch-manipulation ${
                          active
                            ? 'bg-action-soft text-action-hover font-semibold'
                            : 'text-foreground hover:bg-accent'
                        }`}
                      >
                        <Icon size={17} className={active ? 'text-action-hover shrink-0' : 'text-muted-foreground shrink-0'} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm">{item.label}</span>
                          <span className="block truncate text-xs font-normal text-muted-foreground">
                            {item.subtitle}
                          </span>
                        </span>
                      </button>
                    );
                  })}
              </div>
            ))}
          </nav>
        </DrawerContent>
      </Drawer>
    </>
  );
}
