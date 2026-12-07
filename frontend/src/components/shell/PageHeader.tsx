import type { IconComponent } from '@/components/icons';

export interface PageHeaderProps {
  icon?: IconComponent;
  title: string;
  /** The primary sentence a reader came here for; promoted to the page <h1>. */
  answer?: string;
  /** Supporting context line under the primary answer. */
  sub?: string;
  action?: React.ReactNode;
}

/**
 * The opening of every page: a quiet 13px context label above, the primary
 * answer as the Inter 600 <h1>, and an optional supporting line or action.
 */
export function PageHeader({
  icon: Icon,
  title,
  answer,
  sub,
  action,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0 max-w-[68ch]">
        {answer ? (
          <>
            <div className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
              {Icon && <Icon className="h-4 w-4 shrink-0 text-action" strokeWidth={1.85} />}
              <span>{title}</span>
            </div>
            <h1 className="mt-2 text-[22px] leading-[1.22] font-semibold tracking-[-0.02em] text-foreground text-pretty sm:text-[28px]">
              {answer}
            </h1>
          </>
        ) : (
          <div className="flex items-center gap-2.5">
            {Icon && <Icon className="h-5 w-5 shrink-0 text-action" strokeWidth={1.85} />}
            <h1 className="text-[22px] leading-[1.22] font-semibold tracking-[-0.02em] text-foreground sm:text-[28px]">
              {title}
            </h1>
          </div>
        )}
        {sub && (
          <p className="mt-2.5 max-w-[65ch] text-sm leading-relaxed text-muted-foreground">{sub}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
