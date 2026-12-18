import { useEffect, useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import type { RequirementSummary } from '@fde/shared';
import { Avatar, PriorityTag, VersionPill } from '../../components/domain/badges';
import { PlankGauge } from '../../components/domain/plank-gauge';
import { cn, formatRelativeTime } from '../../lib/utils';

export function RequirementCard({
  requirement,
  flashing,
  onOpen,
  dense = false,
}: {
  requirement: RequirementSummary;
  flashing: boolean;
  onOpen: () => void;
  dense?: boolean;
}) {
  const candidates = requirement.tracks.filter((t) => t.candidateVersion && t.status !== 'RELEASED');
  const rolledBack = requirement.tracks.filter((t) => t.rollbackInfo);
  const ref = useRef<HTMLButtonElement>(null);

  // A card that just changed state (webhook / playbook / rollback) brings itself into view.
  useEffect(() => {
    if (flashing) ref.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [flashing]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={onOpen}
      aria-label={`${requirement.key} ${requirement.title}`}
      className={cn(
        'group block w-full rounded-lg border bg-surface p-3 text-left shadow-card transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-raised',
        requirement.hasRollbackAlert ? 'border-alert-line' : 'border-line',
        flashing && 'animate-flash-ring'
      )}
    >
      {rolledBack.length > 0 ? (
        <div
          className="-mx-3 -mt-3 mb-2.5 flex items-center gap-1.5 rounded-t-[7px] bg-alert px-3 py-1 text-2xs font-medium text-white"
          role="note"
          title={rolledBack
            .map((t) => `${t.repoName} ${t.rollbackInfo!.rolledBackFromVersion} 已回滚 → ${t.rollbackInfo!.rolledBackToVersion ?? '无更早版本'}：${t.rollbackInfo!.reason}`)
            .join('\n')}
        >
          <RotateCcw className="h-3 w-3 shrink-0" aria-hidden />
          <span className="shrink-0">回滚待重发</span>
          <span className="min-w-0 truncate font-mono">
            {rolledBack.map((t) => `${t.rollbackInfo!.rolledBackFromVersion}→${t.rollbackInfo!.rolledBackToVersion ?? '—'}`).join(' · ')}
          </span>
        </div>
      ) : null}
      <div className="flex items-center gap-1.5">
        <span className="whitespace-nowrap font-mono text-2xs font-medium text-ink-3">{requirement.key}</span>
        <PriorityTag priority={requirement.priority} />
        <Avatar name={requirement.owner} className="ml-auto" />
      </div>
      <p className="mt-1.5 line-clamp-2 text-sm font-medium leading-5 text-ink">{requirement.title}</p>

      <PlankGauge tracks={requirement.tracks} variant={dense ? 'dense' : 'card'} className="mt-2.5" />

      {requirement.publishedVersions.length > 0 || candidates.length > 0 || rolledBack.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {requirement.publishedVersions.map((v) => (
            <VersionPill key={`${v.repoId}-${v.releaseId}`} repoName={v.repoName} version={v.version} />
          ))}
          {rolledBack.map((t) => (
            <VersionPill key={`rb-${t.id}`} repoName={t.repoName} version={t.rollbackInfo!.rolledBackFromVersion} variant="rolled-back" />
          ))}
          {candidates.map((t) => (
            <VersionPill key={`cand-${t.id}`} repoName={t.repoName} version={t.candidateVersion!} variant="candidate" />
          ))}
        </div>
      ) : null}

      <div className="mt-2.5 flex items-center justify-between text-2xs text-ink-3">
        <span className="truncate">{requirement.owner}</span>
        <span className="shrink-0 tabular-nums">{formatRelativeTime(requirement.updatedAt)}</span>
      </div>
    </button>
  );
}

export function RequirementCardSkeleton() {
  return (
    <div className="space-y-2.5 rounded-lg border border-line bg-surface p-3" aria-hidden>
      <div className="flex items-center gap-2">
        <div className="skeleton h-3 w-14" />
        <div className="skeleton h-3 w-6" />
      </div>
      <div className="skeleton h-3.5 w-11/12" />
      <div className="skeleton h-3.5 w-2/3" />
      <div className="skeleton h-1.5 w-full" />
    </div>
  );
}
