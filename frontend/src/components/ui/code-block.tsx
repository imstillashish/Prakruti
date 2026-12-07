'use client';

import * as React from 'react';
import { Check, Copy } from '@/components/icons';
import { cn } from '@/lib/utils';

export interface CodeBlockProps {
  code: string;
  language?: string;
  title?: string;
  copyLabel?: string;
  showLineNumbers?: boolean;
  maxHeight?: string;
  tone?: 'dark' | 'light';
  className?: string;
}

export function CodeBlock({
  code,
  language,
  title,
  copyLabel = 'Copy',
  showLineNumbers = false,
  maxHeight = '28rem',
  tone = 'dark',
  className,
}: CodeBlockProps) {
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const lines = React.useMemo(() => code.split('\n'), [code]);
  const isDark = tone === 'dark';

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-border',
        isDark ? 'bg-neutral-950 text-neutral-50' : 'bg-card text-foreground',
        className
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-2 border-b px-3.5 py-2',
          isDark ? 'border-neutral-800 bg-neutral-900' : 'border-border bg-muted'
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          {title && (
            <span
              className={cn(
                'truncate text-xs font-medium',
                isDark ? 'text-neutral-200' : 'text-foreground'
              )}
            >
              {title}
            </span>
          )}
          {language && (
            <span
              className={cn(
                'rounded-xs px-1.5 py-0.5 font-mono text-[11.5px]',
                isDark ? 'bg-neutral-800 text-neutral-300' : 'bg-secondary text-muted-foreground'
              )}
            >
              {language}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Copied to clipboard' : copyLabel}
          className={cn(
            'inline-flex min-h-[44px] pointer-fine:min-h-[30px] items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors touch-manipulation',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            isDark
              ? 'text-neutral-300 hover:bg-neutral-800 hover:text-neutral-50'
              : 'text-muted-foreground hover:bg-accent hover:text-foreground'
          )}
        >
          {copied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
          <span>{copied ? 'Copied' : copyLabel}</span>
        </button>
      </div>

      <div className="overflow-auto p-4" style={{ maxHeight }}>
        <pre className="font-mono text-[13px] leading-[1.55] tabular-nums">
          <code>
            {showLineNumbers
              ? lines.map((line, i) => (
                  <span key={i} className="table-row">
                    <span
                      aria-hidden
                      className={cn(
                        'table-cell select-none pr-4 text-right text-[12px]',
                        isDark ? 'text-neutral-500' : 'text-muted-foreground'
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="table-cell whitespace-pre">{line || '\n'}</span>
                  </span>
                ))
              : code}
          </code>
        </pre>
      </div>
    </div>
  );
}
