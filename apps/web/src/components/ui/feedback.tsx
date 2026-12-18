import type { ReactNode } from 'react';
import { CircleAlert, RefreshCcw } from 'lucide-react';
import { describeError } from '../../lib/api-error';
import { cn } from '../../lib/utils';
import { Button } from './button';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('skeleton h-3', className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-10 text-center', className)}>
      {icon ? (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-3 shadow-card">
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-medium text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-xs text-ink-3">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  title = '数据加载失败',
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-lg border border-alert-line bg-alert-soft px-4 py-3 text-sm',
        className
      )}
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-alert" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-alert-ink">{title}</p>
        <p className="mt-0.5 break-words text-xs text-alert-ink/90">{describeError(error)}</p>
      </div>
      {onRetry ? (
        <Button size="sm" variant="danger-soft" icon={<RefreshCcw className="h-3.5 w-3.5" />} onClick={onRetry}>
          重试
        </Button>
      ) : null}
    </div>
  );
}

const BANNER_TONE = {
  alert: 'border-alert-line bg-alert-soft text-alert-ink',
  debt: 'border-debt-line bg-debt-soft text-debt-ink',
  info: 'border-brand/30 bg-brand-soft text-brand-ink',
} as const;

export function Banner({
  tone,
  icon,
  title,
  children,
  actions,
  className,
}: {
  tone: keyof typeof BANNER_TONE;
  icon: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === 'alert' ? 'alert' : 'status'}
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3.5 py-2.5', BANNER_TONE[tone], className)}
    >
      <span className="shrink-0" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">{title}</span>
        {children ? <span className="ml-2 opacity-90">{children}</span> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
