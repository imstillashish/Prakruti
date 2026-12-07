'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { MorMark } from '@/components/brand/MorMark';

export type MinimalFooterVariant = 'Bar' | 'Centered';

export interface MinimalFooterCluster {
  title: string;
  links: { label: string; href: string }[];
}

export interface MinimalFooterProps {
  brand: string;
  clusters: MinimalFooterCluster[];
  status?: string;
  copyright?: string;
  variant?: MinimalFooterVariant;
  className?: string;
}

export function MinimalFooter({
  brand,
  clusters,
  status = 'All systems normal',
  copyright,
  variant = 'Bar',
  className,
}: MinimalFooterProps) {
  const [open, setOpen] = useState<string | null>(null);
  const centered = variant === 'Centered';

  return (
  <footer
  className={cn(
  'w-full border-t border-border bg-card text-foreground',
  className,
  )}
  >
  <div className="mx-auto w-full max-w-[1180px] px-6 py-7">
  <div
  className={cn(
  'flex flex-wrap items-center gap-x-6 gap-y-3',
  centered ? 'justify-center' : 'justify-between',
  )}
  >
  <div
  className={cn('flex items-center gap-3', centered && 'order-2 w-full justify-center')}
  >
  <Link href="/" className="relative inline-flex items-center gap-2 rounded-md transition-opacity duration-150 hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring after:absolute after:-inset-y-2 after:-inset-x-2 after:content-['']">
  <MorMark className="size-7 shrink-0 text-foreground" />
  <span className="whitespace-nowrap text-[14.5px] font-semibold tracking-[-0.3px]">
  {brand}
  </span>
  </Link>
  <span className="text-[12px] tabular-nums text-muted-foreground ">
  {copyright ?? `© ${brand}`}
  </span>
  </div>

  <nav
  aria-label="Footer"
  className={cn(
  'flex flex-wrap items-center gap-x-1 gap-y-1',
  centered && 'order-1 justify-center',
  )}
  >
  {clusters.map((cluster) => {
  const isOpen = open === cluster.title;
  return (
  /**
  * A real Popover rather than an absolutely positioned div.
  *
  * The hand-rolled version had to measure the trigger against the
  * viewport to decide whether to open up or down, and it opened on
  * `mouseenter` — which a touch fires *before* the click, so every
  * tap opened and immediately closed it. Radix handles the flip
  * with collision detection, dismisses on outside click and Escape,
  * and returns focus to the trigger, none of which the div did.
  */
  <Popover
  key={cluster.title}
  open={isOpen}
  onOpenChange={(next) => setOpen(next ? cluster.title : null)}
  >
  <PopoverTrigger
  /* Hover still opens it on a mouse; `pointerType` keeps that
  off touch, where it would fight the tap. */
  onPointerEnter={(event) => {
  if (event.pointerType === 'mouse') setOpen(cluster.title);
  }}
  className={cn(
  'relative h-11 cursor-pointer rounded-md px-2.5 text-[13px] transition-[color,background-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring after:absolute after:-inset-y-1.5 after:-inset-x-1',
  "after:content-['']",
  isOpen
  ? 'bg-secondary text-foreground'
  : 'text-muted-foreground hover:text-foreground',
  )}
  >
  {cluster.title}
  </PopoverTrigger>

  <PopoverContent
  align="start"
  sideOffset={6}
  onOpenAutoFocus={(event) => event.preventDefault()}
  onPointerLeave={() => setOpen(null)}
  className="w-auto min-w-[168px] rounded-lg border border-border bg-popover p-1 shadow-[var(--shadow-popover)]"
  >
  <ul>
  {cluster.links.map((link) => (
  <li key={link.label}>
  <a
  href={link.href}
  className="block rounded-md px-2.5 py-2 text-[13px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
  >
  {link.label}
  </a>
  </li>
  ))}
  </ul>
  </PopoverContent>
  </Popover>
  );
  })}
  </nav>

  <div className={cn('flex items-center gap-4', centered && 'order-3')}>
  {status && (
  <span className="hidden sm:inline-flex text-[12px] text-muted-foreground">
  {status}
  </span>
  )}
  </div>
  </div>
  </div>
  </footer>
  );
}

export default MinimalFooter;
