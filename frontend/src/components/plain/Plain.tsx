// The reading system. Two ideas, applied everywhere:
//
// 1. A page opens with an ANSWER, not a dashboard. One sentence in the largest
//    type on the page says what the data means, and the evidence ships behind
//    it. `Answer` is that sentence; `More` is the door to the working.
// 2. Prose is set at a measure you can actually read. `Prose` caps itself at
//    ~68ch and steps the type up from the monospace the panels default to.

'use client';

import { useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface AnswerProps {
  children: React.ReactNode;
  detail?: React.ReactNode;
}

export function Answer({ children, detail }: AnswerProps) {
  return (
    <div className="max-w-[68ch]">
      <p className="text-[17px] sm:text-lg leading-[1.5] text-foreground tracking-[-0.01em] text-pretty">
        {children}
      </p>
      {detail && (
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{detail}</p>
      )}
    </div>
  );
}

export interface ProseProps {
  children: React.ReactNode;
  className?: string;
}

export function Prose({ children, className }: ProseProps) {
  return (
    <div className={cn('max-w-[68ch] text-[14px] leading-[1.65] text-foreground/90', className)}>
      {children}
    </div>
  );
}

export interface MoreProps {
  label?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
}

/**
 * The app's single disclosure primitive: a hairline trigger expanding into
 * the dense working behind an answer, animated via height/opacity over 150ms.
 */
export function More({
  label = 'How this was worked out',
  children,
  defaultOpen = false,
  className,
}: MoreProps) {
  const [open, setOpen] = useState(defaultOpen);
  const reduce = useReducedMotion();
  const id = useId();

  return (
    <section className={cn('border-t border-border pt-3', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="group flex min-h-[44px] items-center gap-2 rounded-md px-1 text-sm font-semibold text-foreground transition-colors hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring touch-manipulation"
      >
        <span>{open ? 'Hide the working' : label}</span>
        <span aria-hidden className="text-muted-foreground text-sm transition-colors group-hover:text-action-hover">
          {open ? '−' : '+'}
        </span>
      </button>
      <div className="overflow-hidden">
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              id={id}
              initial={reduce ? { opacity: 1, height: 'auto' } : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={reduce ? { opacity: 0, height: 0 } : { height: 0, opacity: 0 }}
              transition={
                reduce
                  ? { duration: 0 }
                  : { duration: 0.15, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <div className="pt-4 pb-1">{children}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
