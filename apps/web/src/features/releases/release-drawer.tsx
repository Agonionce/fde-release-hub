import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, GitPullRequest, Minus, RotateCcw } from 'lucide-react';
import type { ReleaseDetail } from '@fde/shared';
import { PriorityTag, ReleaseStatusBadge, ReleaseTypeBadge, StatusPill } from '../../components/domain/badges';
import { Button } from '../../components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/feedback';
import { Sheet } from '../../components/ui/overlay';
import { apiClient } from '../../lib/api-client';
import { useResource } from '../../lib/use-resource';
import { cn, formatDateTime, shortSha } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';
import { LazyRollbackDialog, preloadRollbackDialog } from './lazy-rollback-dialog';

export function Flag({ ok, label, pendingLabel, na }: { ok: boolean; label: string; pendingLabel: string; na?: boolean }) {
  if (na) {
    return (
      <span className="inline-flex items-center gap-1 text-2xs text-ink-3">
        <Minus className="h-3 w-3" aria-hidden />
        不适用
      </span>
    );
  }
  return (
    <span className={cn('inline-flex items-center gap-1 text-2xs font-medium', ok ? 'text-st-rel-ink' : 'text-debt-ink')}>
      {ok ? <Check className="h-3 w-3" aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-debt" aria-hidden />}
      {ok ? label : pendingLabel}
    </span>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-2xs text-ink-3">{label}</dt>
      <dd className="mt-0.5 truncate text-sm text-ink">{children}</dd>
    </div>
  );
}

function Body({ release }: { release: ReleaseDetail }) {
  const ws = useWorkspace();
  const trunk = release.releaseType === 'TRUNK_TAG';
  return (
    <>
      {release.status === 'ROLLED_BACK' ? (
        <div className="flex items-start gap-2 border-b border-alert-line bg-alert-soft px-5 py-3 text-sm text-alert-ink" role="alert">
          <RotateCcw className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">
              已于 {formatDateTime(release.rolledBackAt)} 回滚{release.rolledBackToVersion ? `至 ${release.rolledBackToVersion}` : ''}
            </p>
            <p className="mt-0.5 text-xs">原因：{release.rollbackReason ?? '—'}</p>
          </div>
        </div>
      ) : null}

      <section className="border-b border-line px-5 py-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <Fact label="分支">
            <span className="font-mono text-xs">{release.branchName ?? '—'}</span>
          </Fact>
          <Fact label="Tag">
            <span className="font-mono text-xs">{release.tagName ?? '—'}</span>
          </Fact>
          <Fact label="Commit">
            <span className="font-mono text-xs">{shortSha(release.commitSha)}</span>
          </Fact>
          <Fact label="创建">{formatDateTime(release.createdAt)}</Fact>
          <Fact label="发布">{formatDateTime(release.publishedAt)}</Fact>
          <Fact label="同步">
            <span className="flex flex-col gap-0.5">
              <Flag ok={release.mergedToStable} label="已合入稳定分支" pendingLabel="未合入稳定分支" />
              <Flag ok={release.backMergedToTrunk} label="已反合开发主干" pendingLabel="待反合至 develop" na={trunk} />
            </span>
          </Fact>
        </dl>
        {release.notes ? <p className="mt-3 rounded-md bg-canvas px-3 py-2 text-sm text-ink-2">{release.notes}</p> : null}
      </section>

      <section className="border-b border-line px-5 py-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-ink">Release Notes · 需求清单</h3>
          <span className="text-2xs text-ink-3">{release.requirements.length} 项</span>
        </div>
        {release.requirements.length === 0 ? (
          <p className="text-xs text-ink-3">该版本没有交付新的需求。</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
            {release.requirements.map((item) => (
              <li key={item.requirementId}>
                <button
                  type="button"
                  onClick={() => ws.openRequirement(item.requirementId)}
                  className="block w-full px-3 py-2.5 text-left transition-colors duration-150 hover:bg-canvas"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-2xs font-medium text-ink-3">{item.key}</span>
                    <PriorityTag priority={item.priority} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{item.title}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-3">
                    <span className="inline-flex items-center gap-1">
                      本仓 <StatusPill status={item.repoTrackStatus} />
                    </span>
                    <span className="inline-flex items-center gap-1">
                      整体 <StatusPill status={item.overallStatus} />
                    </span>
                    <span>{item.owner}</span>
                  </div>
                  {item.mergeRequestTitle ? (
                    <p className="mt-1 flex items-center gap-1 truncate text-2xs text-ink-3">
                      <GitPullRequest className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate">{item.mergeRequestTitle}</span>
                      {item.sourceBranch ? <span className="shrink-0 font-mono">· {item.sourceBranch}</span> : null}
                    </p>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="px-5 py-4">
        <h3 className="mb-3 text-sm font-semibold text-ink">包含的 MR</h3>
        {release.mergeRequests.length === 0 ? (
          <p className="text-xs text-ink-3">没有记录到 MR。</p>
        ) : (
          <ul className="space-y-1.5">
            {release.mergeRequests.map((mr) => (
              <li key={mr.id} className="rounded-md border border-line px-3 py-2 text-sm">
                <span className="mr-1.5 font-mono text-2xs text-ink-3">!{mr.externalMrId}</span>
                {mr.title}
                <p className="mt-0.5 flex items-center gap-1 font-mono text-2xs text-ink-3">
                  {mr.sourceBranch} <ArrowRight className="h-3 w-3" aria-hidden /> {mr.targetBranch} · {mr.author}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function ReleaseDrawer() {
  const ws = useWorkspace();
  const id = ws.openReleaseId;
  const resource = useResource(id ? () => apiClient.getRelease(id) : null, [ws.revision], id ?? '');
  const release = resource.data;
  const [rollbackTarget, setRollbackTarget] = useState<ReleaseDetail | null>(null);

  return (
    <>
      <Sheet
        open={Boolean(id)}
        onClose={() => ws.openRelease(null)}
        label={release ? `${release.repoName} ${release.version} 版本详情` : '版本详情'}
        header={
          release ? (
            <div className="pr-10">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-xs text-ink-3">{release.repoName}</span>
                <ReleaseTypeBadge type={release.releaseType} />
                <ReleaseStatusBadge status={release.status} />
              </div>
              <h2
                className={cn(
                  'mt-1 font-mono text-xl font-semibold text-ink',
                  release.status === 'ROLLED_BACK' && 'text-alert-ink line-through decoration-alert/40'
                )}
              >
                {release.version}
              </h2>
            </div>
          ) : (
            <div className="space-y-2 pr-10">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-32" />
            </div>
          )
        }
        footer={
          release?.status === 'PUBLISHED' ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-2xs text-ink-3">线上异常时可立即回滚，受影响需求会被自动标记。</p>
              <Button
                variant="danger"
                size="sm"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onMouseEnter={preloadRollbackDialog}
                onFocus={preloadRollbackDialog}
                onClick={() => setRollbackTarget(release)}
              >
                紧急版本回滚
              </Button>
            </div>
          ) : undefined
        }
      >
        {resource.error && !release ? (
          <div className="p-5">
            <ErrorState error={resource.error} onRetry={resource.reload} title="版本详情加载失败" />
          </div>
        ) : release ? (
          <Body release={release} />
        ) : resource.loading ? (
          <div className="space-y-4 p-5">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : (
          <EmptyState title="版本不存在" />
        )}
      </Sheet>
      <LazyRollbackDialog release={rollbackTarget} onClose={() => setRollbackTarget(null)} />
    </>
  );
}
