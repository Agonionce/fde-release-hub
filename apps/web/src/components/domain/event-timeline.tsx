import { ArrowRight, GitBranch, GitCommitHorizontal, GitMerge, GitPullRequest, RefreshCcw, Rocket, RotateCcw, Tag } from 'lucide-react';
import type { GitEventTimelineItem } from '@fde/shared';
import { EVENT_TYPE_LABEL } from '../../lib/presentation';
import { cn, formatDateTime } from '../../lib/utils';
import { StatusPill } from './badges';

const EVENT_ICON: Record<string, typeof GitBranch> = {
  'branch.created': GitBranch,
  'commit.pushed': GitCommitHorizontal,
  'mr.opened': GitPullRequest,
  'mr.updated': RefreshCcw,
  'mr.merged': GitMerge,
  'tag.pushed': Tag,
  'release.published': Rocket,
  'release.rolled_back': RotateCcw,
};

export function EventTimeline({
  items,
  showRepo = true,
  className,
}: {
  items: readonly GitEventTimelineItem[];
  showRepo?: boolean;
  className?: string;
}) {
  return (
    <ol className={cn('relative', className)}>
      {items.map((item, index) => {
        const Icon = EVENT_ICON[item.eventType] ?? GitCommitHorizontal;
        const rollback = item.eventType === 'release.rolled_back';
        const changed = item.statusBefore && item.statusAfter && item.statusBefore !== item.statusAfter;
        return (
          <li key={item.id} className="relative flex gap-3 pb-4 last:pb-0">
            {index < items.length - 1 ? (
              <span aria-hidden className="absolute left-[11px] top-6 h-[calc(100%-20px)] w-px bg-line" />
            ) : null}
            <span
              className={cn(
                'relative z-[1] mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-surface',
                rollback ? 'border-alert-line text-alert' : 'border-line text-ink-3'
              )}
            >
              <Icon className="h-3 w-3" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className={cn('font-medium', rollback ? 'text-alert-ink' : 'text-ink')}>
                  {EVENT_TYPE_LABEL[item.eventType] ?? item.eventType}
                </span>
                <code className="rounded bg-rail px-1 font-mono text-2xs text-ink-3">{item.eventType}</code>
                {showRepo ? <span className="font-mono text-2xs text-ink-3">{item.repoName}</span> : null}
                <span className="ml-auto tabular-nums text-2xs text-ink-3">{formatDateTime(item.createdAt)}</span>
              </div>
              <p className="mt-0.5 break-words text-sm text-ink-2">{item.summary}</p>
              {changed || item.requirementKeys.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {item.requirementKeys.map((key) => (
                    <span key={key} className="rounded border border-line bg-surface px-1 font-mono text-2xs text-ink-2">
                      {key}
                    </span>
                  ))}
                  {changed ? (
                    <span className="inline-flex items-center gap-1">
                      <StatusPill status={item.statusBefore!} />
                      <ArrowRight className="h-3 w-3 text-ink-4" aria-label="流转为" />
                      <StatusPill status={item.statusAfter!} />
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
