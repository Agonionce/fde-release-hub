import type { ReactNode } from 'react';
import { GitBranch, GitMerge, RotateCcw, Tag } from 'lucide-react';
import type {
  CIStatus,
  MergeRequestState,
  ReleaseStatus,
  ReleaseType,
  RequirementPriority,
  RequirementStatus,
  ReviewStatus,
  WorkflowMode,
} from '@fde/shared';
import {
  BUSINESS_TILE_TINTS,
  CI_META,
  MR_STATE_META,
  PRIORITY_META,
  RELEASE_STATUS_META,
  RELEASE_TYPE_META,
  REVIEW_META,
  STATUS_TONE,
  WORKFLOW_MODE_META,
} from '../../lib/presentation';
import { cn, getStatusLabel, hashBucket } from '../../lib/utils';

export function Pill({ className, children, title }: { className?: string; children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 text-2xs font-medium',
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusDot({ status, className }: { status: RequirementStatus; className?: string }) {
  return <span aria-hidden className={cn('inline-block h-2 w-2 shrink-0 rounded-full', STATUS_TONE[status].solid, className)} />;
}

export function StatusPill({ status, className }: { status: RequirementStatus; className?: string }) {
  return (
    <Pill className={cn(STATUS_TONE[status].pill, className)}>
      <StatusDot status={status} className="h-1.5 w-1.5" />
      {getStatusLabel(status)}
    </Pill>
  );
}

export function WorkflowModeBadge({ mode, compact = false }: { mode: WorkflowMode; compact?: boolean }) {
  const meta = WORKFLOW_MODE_META[mode];
  return (
    <Pill
      title={meta.hint}
      className={cn(
        'border',
        mode === 'TRUNK_BASED' ? 'border-brand/30 bg-brand-soft text-brand-ink' : 'border-st-merged/30 bg-st-merged-soft text-st-merged-ink'
      )}
    >
      {mode === 'TRUNK_BASED' ? <GitMerge className="h-3 w-3" aria-hidden /> : <GitBranch className="h-3 w-3" aria-hidden />}
      {compact ? meta.short : meta.label}
    </Pill>
  );
}

export function ReleaseTypeBadge({ type }: { type: ReleaseType }) {
  const meta = RELEASE_TYPE_META[type];
  return <Pill className={meta.pill}>{meta.label}</Pill>;
}

export function ReleaseStatusBadge({ status }: { status: ReleaseStatus }) {
  const meta = RELEASE_STATUS_META[status];
  return (
    <Pill className={meta.pill}>
      <span aria-hidden className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />
      {meta.label}
    </Pill>
  );
}

export function CiBadge({ status }: { status: CIStatus }) {
  const meta = CI_META[status];
  return <Pill className={meta.pill}>{meta.label}</Pill>;
}

export function ReviewBadge({ status }: { status: ReviewStatus }) {
  const meta = REVIEW_META[status];
  return <Pill className={meta.pill}>{meta.label}</Pill>;
}

export function MrStateBadge({ state }: { state: MergeRequestState }) {
  const meta = MR_STATE_META[state];
  return <Pill className={meta.pill}>{meta.label}</Pill>;
}

export function PriorityTag({ priority }: { priority: RequirementPriority }) {
  const meta = PRIORITY_META[priority];
  return (
    <span
      className={cn(
        'inline-flex h-[18px] items-center rounded border px-1 font-mono text-2xs font-semibold leading-none',
        meta.className
      )}
    >
      {meta.label}
    </span>
  );
}

export function VersionPill({
  repoName,
  version,
  variant = 'live',
}: {
  repoName?: string;
  version: string;
  variant?: 'live' | 'rolled-back' | 'candidate';
}) {
  return (
    <span
      title={
        variant === 'rolled-back'
          ? `${repoName ?? ''} ${version} 已被回滚`
          : variant === 'candidate'
            ? `${repoName ?? ''} 候选版本 ${version}（release 分支已切出，尚未发布）`
            : `${repoName ?? ''} 线上版本 ${version}`
      }
      className={cn(
        'inline-flex h-5 max-w-full shrink-0 items-center gap-1 rounded border px-1.5 font-mono text-2xs',
        variant === 'live' && 'border-st-rel/30 bg-st-rel-soft text-st-rel-ink',
        variant === 'rolled-back' && 'border-alert-line bg-surface text-alert-ink line-through decoration-alert/60',
        variant === 'candidate' && 'border-dashed border-st-test bg-surface text-st-test-ink'
      )}
    >
      <Tag className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">
        {repoName ? `${repoName}@` : ''}
        {version}
      </span>
    </span>
  );
}

export function RollbackBadge({ label = '回滚待重发' }: { label?: string }) {
  return (
    <Pill className="bg-alert text-white">
      <RotateCcw className="h-3 w-3" aria-hidden />
      {label}
    </Pill>
  );
}

export function BackMergeBadge({ compact = false }: { compact?: boolean }) {
  return (
    <Pill className="border border-debt-line bg-debt-soft text-debt-ink" title="稳定分支有 Hotfix / 发布提交尚未反合至开发主干">
      <GitMerge className="h-3 w-3" aria-hidden />
      {compact ? '待反合' : '待反合至 develop'}
    </Pill>
  );
}

export function BusinessTile({ businessKey, size = 'md' }: { businessKey: string; size?: 'sm' | 'md' | 'lg' }) {
  const tint = BUSINESS_TILE_TINTS[hashBucket(businessKey, BUSINESS_TILE_TINTS.length)];
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md font-mono font-bold tracking-tight',
        tint,
        size === 'sm' && 'h-5 w-5 text-[8px]',
        size === 'md' && 'h-7 w-7 text-[10px]',
        size === 'lg' && 'h-9 w-9 text-xs'
      )}
    >
      {businessKey.slice(0, 3)}
    </span>
  );
}

const AVATAR_TINTS = [
  'bg-brand-soft text-brand-ink',
  'bg-st-merged-soft text-st-merged-ink',
  'bg-st-pend-soft text-st-pend-ink',
  'bg-st-rel-soft text-st-rel-ink',
  'bg-debt-soft text-debt-ink',
];

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initial = name.trim().slice(0, 1).toUpperCase() || '?';
  return (
    <span
      title={name}
      aria-hidden
      className={cn(
        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-2xs font-semibold',
        AVATAR_TINTS[hashBucket(name, AVATAR_TINTS.length)],
        className
      )}
    >
      {initial}
    </span>
  );
}

export function BranchLabel({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1 font-mono text-2xs text-ink-2', className)} title={name}>
      <GitBranch className="h-3 w-3 shrink-0 text-ink-4" aria-hidden />
      <span className="truncate">{name}</span>
    </span>
  );
}
