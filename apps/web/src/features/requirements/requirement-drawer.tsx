import type { ReactNode } from 'react';
import { ArrowRight, GitPullRequest, History, RotateCcw } from 'lucide-react';
import type { MergeRequestRecord, RequirementDetail } from '@fde/shared';
import {
  Avatar,
  BranchLabel,
  CiBadge,
  MrStateBadge,
  PriorityTag,
  ReleaseStatusBadge,
  ReleaseTypeBadge,
  ReviewBadge,
  RollbackBadge,
  StatusPill,
  VersionPill,
  WorkflowModeBadge,
} from '../../components/domain/badges';
import { EventTimeline } from '../../components/domain/event-timeline';
import { PlankGauge } from '../../components/domain/plank-gauge';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/feedback';
import { Sheet } from '../../components/ui/overlay';
import { apiClient } from '../../lib/api-client';
import { useResource } from '../../lib/use-resource';
import { cn, formatDateTime, shortSha } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-line px-5 py-4 last:border-0">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function MrRow({ mr }: { mr: MergeRequestRecord }) {
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2">
      <div className="flex items-start gap-2">
        <GitPullRequest className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm text-ink">
            <span className="mr-1.5 font-mono text-2xs text-ink-3">!{mr.externalMrId}</span>
            {mr.title}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1 font-mono text-2xs text-ink-3">
            <span className="truncate">{mr.sourceBranch}</span>
            <ArrowRight className="h-3 w-3 shrink-0" aria-hidden />
            <span className="truncate">{mr.targetBranch}</span>
            {mr.mergeCommitSha ? <span className="ml-1">· {shortSha(mr.mergeCommitSha)}</span> : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <MrStateBadge state={mr.state} />
            {mr.isDraft ? <span className="rounded bg-rail px-1.5 text-2xs leading-5 text-ink-3">草稿</span> : null}
            <CiBadge status={mr.ciStatus} />
            <ReviewBadge status={mr.reviewStatus} />
            {mr.isBackMerge ? <span className="rounded bg-debt-soft px-1.5 text-2xs leading-5 text-debt-ink">反合 MR</span> : null}
            <span className="ml-auto text-2xs text-ink-3">
              {mr.author} · {formatDateTime(mr.mergedAt ?? mr.updatedAt)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function DrawerBody({ detail }: { detail: RequirementDetail }) {
  const ws = useWorkspace();
  const rollbacks = detail.tracks.filter((t) => t.rollbackInfo);
  const history = detail.releaseHistory;

  return (
    <>
      {rollbacks.length > 0 ? (
        <div className="space-y-2 border-b border-alert-line bg-alert-soft px-5 py-3">
          {rollbacks.map((t) => (
            <div key={t.id} className="flex items-start gap-2 text-sm text-alert-ink" role="alert">
              <RotateCcw className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div>
                <p className="font-semibold">
                  {t.repoName} {t.rollbackInfo!.rolledBackFromVersion} 已回滚
                  {t.rollbackInfo!.rolledBackToVersion ? ` → ${t.rollbackInfo!.rolledBackToVersion}` : '（无更早已发布版本）'}
                </p>
                <p className="mt-0.5 text-xs">
                  原因：{t.rollbackInfo!.reason} · {formatDateTime(t.rollbackInfo!.occurredAt)}。代码仍在 Git 中，该仓轨迹退回「已合入」等待 Hotfix 或重新发版。
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <Section title="仓库轨迹" aside={<span className="text-2xs text-ink-3">整体状态 = 各仓最低状态</span>}>
        <PlankGauge tracks={detail.tracks} variant="detail" />
        <div className="mt-4 space-y-3">
          {detail.tracks.map((track) => (
            <div key={track.id} className="rounded-lg border border-line bg-canvas/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-medium text-ink">{track.repoName}</span>
                <WorkflowModeBadge mode={track.workflowMode} compact />
                <StatusPill status={track.status} />
                {track.rollbackInfo ? <RollbackBadge /> : null}
                <span className="ml-auto flex flex-wrap gap-1">
                  {track.publishedVersion ? <VersionPill version={track.publishedVersion} /> : null}
                  {track.candidateVersion && track.status !== 'RELEASED' ? (
                    <VersionPill version={track.candidateVersion} variant="candidate" />
                  ) : null}
                </span>
              </div>
              <div className="mt-2 grid gap-1 text-2xs text-ink-3 sm:grid-cols-2">
                <span className="flex min-w-0 items-center gap-1">
                  活跃分支 {track.activeBranch ? <BranchLabel name={track.activeBranch} /> : <span>—</span>}
                </span>
                <span className="sm:text-right">
                  {track.publishedAt ? `发布于 ${formatDateTime(track.publishedAt)}` : `更新于 ${formatDateTime(track.updatedAt)}`}
                </span>
              </div>
              {track.latestMr ? (
                <div className="mt-2">
                  <MrRow mr={track.latestMr} />
                </div>
              ) : (
                <p className="mt-2 text-2xs text-ink-3">尚无 MR，发起 MR 后进入「测试中」</p>
              )}
            </div>
          ))}
        </div>
      </Section>

      <Section title="版本归因" aside={<History className="h-4 w-4 text-ink-4" aria-hidden />}>
        {history.length === 0 ? (
          <p className="text-xs text-ink-3">尚未随任何版本发布。</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {history.map((rel) => {
              const active = detail.publishedVersions.some((p) => p.releaseId === rel.releaseId);
              return (
                <li key={`${rel.releaseId}-${rel.repoId}`}>
                  <button
                    type="button"
                    onClick={() => ws.openRelease(rel.releaseId)}
                    className={cn(
                      'flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left text-sm transition-colors duration-150 hover:bg-canvas',
                      rel.releaseStatus === 'ROLLED_BACK' && 'bg-alert-soft/40'
                    )}
                  >
                    <span className="font-mono text-xs text-ink-2">{rel.repoName}</span>
                    <VersionPill version={rel.version} variant={rel.releaseStatus === 'ROLLED_BACK' ? 'rolled-back' : 'live'} />
                    <ReleaseTypeBadge type={rel.releaseType} />
                    <ReleaseStatusBadge status={rel.releaseStatus} />
                    {active ? <span className="text-2xs font-medium text-st-rel-ink">当前线上</span> : null}
                    <span className="ml-auto text-2xs tabular-nums text-ink-3">{formatDateTime(rel.releasedAt)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title={`分支与 MR`} aside={<span className="text-2xs text-ink-3">{detail.branches.length} 分支 · {detail.mergeRequests.length} MR</span>}>
        {detail.branches.length === 0 && detail.mergeRequests.length === 0 ? (
          <p className="text-xs text-ink-3">尚无关联分支或 MR。</p>
        ) : (
          <div className="space-y-3">
            {detail.branches.length > 0 ? (
              <ul className="space-y-1">
                {detail.branches.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-2xs text-ink-3">
                    <span className="font-mono text-ink-2">{b.repoName}</span>
                    <BranchLabel name={b.name} />
                    <span>基于 {b.baseBranch}</span>
                    {b.headSha ? <span className="font-mono">{shortSha(b.headSha)}</span> : null}
                    <span className="ml-auto inline-flex items-center gap-1">
                      <Avatar name={b.author} className="h-4 w-4 text-[9px]" />
                      {formatDateTime(b.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {detail.mergeRequests.map((mr) => (
              <MrRow key={mr.id} mr={mr} />
            ))}
          </div>
        )}
      </Section>

      <Section title="Git 事件时间线" aside={<span className="text-2xs text-ink-3">按时间正序</span>}>
        {detail.timeline.length === 0 ? (
          <p className="text-xs text-ink-3">暂无 Webhook 事件。可在模拟器中推送事件观察状态流转。</p>
        ) : (
          <EventTimeline items={detail.timeline} />
        )}
      </Section>
    </>
  );
}

export function RequirementDrawer() {
  const ws = useWorkspace();
  const id = ws.openRequirementId;
  const resource = useResource(id ? () => apiClient.getRequirement(id) : null, [ws.revision], id ?? '');
  const detail = resource.data;

  return (
    <Sheet
      open={Boolean(id)}
      onClose={() => ws.openRequirement(null)}
      label={detail ? `${detail.key} 需求详情` : '需求详情'}
      header={
        detail ? (
          <div className="pr-10">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-medium text-ink-3">{detail.key}</span>
              <PriorityTag priority={detail.priority} />
              <StatusPill status={detail.status} />
              {detail.hasRollbackAlert ? <RollbackBadge /> : null}
            </div>
            <h2 className="mt-1.5 text-lg font-semibold leading-6 text-ink">{detail.title}</h2>
            {detail.description ? <p className="mt-1 text-sm text-ink-3">{detail.description}</p> : null}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-3">
              <span className="inline-flex items-center gap-1">
                <Avatar name={detail.owner} className="h-4 w-4 text-[9px]" /> {detail.owner}
              </span>
              <span>创建 {formatDateTime(detail.createdAt)}</span>
              <span>更新 {formatDateTime(detail.updatedAt)}</span>
              {detail.publishedVersions.length > 0 ? (
                <span className="flex flex-wrap gap-1">
                  {detail.publishedVersions.map((v) => (
                    <VersionPill key={v.releaseId} repoName={v.repoName} version={v.version} />
                  ))}
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="space-y-2 pr-10">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-3/4" />
          </div>
        )
      }
    >
      {resource.error && !detail ? (
        <div className="p-5">
          <ErrorState error={resource.error} onRetry={resource.reload} title="需求详情加载失败" />
        </div>
      ) : detail ? (
        <DrawerBody detail={detail} />
      ) : resource.loading ? (
        <div className="space-y-4 p-5" aria-label="正在加载需求详情">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <EmptyState title="需求不存在" />
      )}
    </Sheet>
  );
}
