import { useEffect, useState } from 'react';
import { LoaderCircle, Rocket, RotateCcw } from 'lucide-react';
import type { ReleaseStatus, ReleaseSummary } from '@fde/shared';
import { ReleaseStatusBadge, ReleaseTypeBadge, WorkflowModeBadge } from '../../components/domain/badges';
import { Button } from '../../components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/feedback';
import { SegmentedControl } from '../../components/ui/form';
import { apiClient } from '../../lib/api-client';
import { useResource } from '../../lib/use-resource';
import { cn, formatDateTime, formatRelativeTime } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';
import { BusinessContext, PageHeader, SimulatorToggle } from '../shell/page-header';
import { Flag } from './release-drawer';
import { LazyRollbackDialog, preloadRollbackDialog } from './lazy-rollback-dialog';

type StatusFilter = ReleaseStatus | 'ALL';

export function ReleasesView() {
  const ws = useWorkspace();
  const business = ws.activeBusiness;
  const businessId = ws.activeBusinessId;
  const [repoId, setRepoId] = useState('ALL');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [rollbackTarget, setRollbackTarget] = useState<ReleaseSummary | null>(null);

  useEffect(() => {
    setRepoId('ALL');
    setStatus('ALL');
  }, [businessId]);

  const resource = useResource(
    businessId
      ? () =>
          apiClient.listReleases(businessId, {
            repoId: repoId === 'ALL' ? undefined : repoId,
            status: status === 'ALL' ? undefined : status,
          })
      : null,
    [ws.revision, repoId, status],
    businessId ?? ''
  );
  const releases = resource.data;
  const loading = resource.loading || !businessId;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="版本发布" actions={<SimulatorToggle />} />
      <BusinessContext />

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="space-y-4 p-3 sm:p-4">
          <section aria-label="各仓库线上版本" className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-px bg-line">
              {business
                ? business.repositories.map((repo) => (
                    <div key={repo.id} className="flex items-center gap-3 bg-surface px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-mono text-sm font-medium text-ink">{repo.name}</span>
                          <WorkflowModeBadge mode={repo.workflowMode} compact />
                        </div>
                        <p className="mt-0.5 text-2xs text-ink-3">
                          {repo.needsBackMerge ? (
                            <span className="font-medium text-debt-ink">
                              待反合 {repo.workflowConfig.stableBranch} → {repo.workflowConfig.trunkBranch}
                            </span>
                          ) : repo.lastBackMergedAt ? (
                            `最近反合 ${formatRelativeTime(repo.lastBackMergedAt)}`
                          ) : (
                            repo.workflowMode === 'TRUNK_BASED' ? `Tag 规则 ${repo.workflowConfig.tagPattern}` : '暂无反合记录'
                          )}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xs text-ink-3">线上版本</p>
                        <p className="font-mono text-sm font-semibold text-ink">{repo.latestPublishedVersion ?? '未发布'}</p>
                      </div>
                    </div>
                  ))
                : [0, 1].map((i) => (
                    <div key={i} className="space-y-2 bg-surface px-4 py-3">
                      <Skeleton className="w-1/2" />
                      <Skeleton className="w-1/3" />
                    </div>
                  ))}
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              label="按仓库筛选"
              size="sm"
              value={repoId}
              onChange={setRepoId}
              options={[
                { value: 'ALL', label: '全部仓库' },
                ...(business?.repositories.map((r) => ({ value: r.id, label: <span className="font-mono">{r.name}</span> })) ?? []),
              ]}
            />
            <SegmentedControl<StatusFilter>
              label="按状态筛选"
              size="sm"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'ALL', label: '全部状态' },
                { value: 'PUBLISHED', label: '已发布' },
                { value: 'IN_PROGRESS', label: '发布中' },
                { value: 'ROLLED_BACK', label: '已回滚' },
              ]}
            />
            <span className="ml-auto inline-flex items-center gap-1.5 text-2xs text-ink-3">
              {resource.refreshing ? <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden /> : null}
              {releases ? `${releases.length} 个版本` : ''}
            </span>
          </div>

          {resource.error && !releases ? (
            <ErrorState error={resource.error} onRetry={resource.reload} title="版本列表加载失败" />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
              <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                <thead className="bg-canvas text-2xs text-ink-3">
                  <tr className="border-b border-line">
                    <th scope="col" className="px-3 py-2 font-medium">版本</th>
                    <th scope="col" className="px-3 py-2 font-medium">状态</th>
                    <th scope="col" className="w-[34%] px-3 py-2 font-medium">交付需求（Release Notes）</th>
                    <th scope="col" className="px-3 py-2 font-medium">分支同步</th>
                    <th scope="col" className="px-3 py-2 font-medium">发布时间</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      <span className="sr-only">操作</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading
                    ? Array.from({ length: 4 }).map((_, i) => (
                        <tr key={i} className="border-b border-line last:border-0">
                          {Array.from({ length: 6 }).map((__, j) => (
                            <td key={j} className="px-3 py-3">
                              <Skeleton className="w-2/3" />
                            </td>
                          ))}
                        </tr>
                      ))
                    : releases?.map((rel) => (
                        <tr
                          key={rel.id}
                          onClick={() => ws.openRelease(rel.id)}
                          className={cn(
                            'cursor-pointer border-b border-line align-top transition-colors duration-150 last:border-0 hover:bg-canvas',
                            rel.status === 'ROLLED_BACK' && 'bg-alert-soft/40'
                          )}
                        >
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                ws.openRelease(rel.id);
                              }}
                              className={cn(
                                'font-mono text-sm font-semibold text-ink hover:text-brand',
                                rel.status === 'ROLLED_BACK' && 'text-alert-ink line-through decoration-alert/40'
                              )}
                            >
                              {rel.version}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-2xs text-ink-3">{rel.repoName}</span>
                              <ReleaseTypeBadge type={rel.releaseType} />
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <ReleaseStatusBadge status={rel.status} />
                            {rel.status === 'ROLLED_BACK' ? (
                              <p className="mt-1 max-w-[180px] truncate text-2xs text-alert-ink" title={rel.rollbackReason ?? ''}>
                                → {rel.rolledBackToVersion ?? '无'} · {rel.rollbackReason}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-3 py-2.5">
                            {rel.requirements.length === 0 ? (
                              <span className="text-2xs text-ink-3">无新增需求</span>
                            ) : (
                              <ul className="space-y-0.5">
                                {rel.requirements.slice(0, 3).map((item) => (
                                  <li key={item.requirementId} className="flex items-center gap-1.5 text-xs">
                                    <span className="font-mono text-2xs text-ink-3">{item.key}</span>
                                    <span className="truncate text-ink-2">{item.title}</span>
                                  </li>
                                ))}
                                {rel.requirements.length > 3 ? (
                                  <li className="text-2xs text-ink-3">另 {rel.requirements.length - 3} 项…</li>
                                ) : null}
                              </ul>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-col gap-0.5">
                              <Flag ok={rel.mergedToStable} label="已合入稳定分支" pendingLabel="未合入稳定分支" />
                              <Flag
                                ok={rel.backMergedToTrunk}
                                label="已反合"
                                pendingLabel="待反合 develop"
                                na={rel.releaseType === 'TRUNK_TAG'}
                              />
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums text-ink-2">
                            {formatDateTime(rel.publishedAt ?? rel.createdAt)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {rel.status === 'PUBLISHED' ? (
                              <Button
                                size="xs"
                                variant="danger-soft"
                                icon={<RotateCcw className="h-3 w-3" />}
                                onMouseEnter={preloadRollbackDialog}
                                onFocus={preloadRollbackDialog}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRollbackTarget(rel);
                                }}
                              >
                                回滚
                              </Button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
              {!loading && releases?.length === 0 ? (
                <EmptyState
                  icon={<Rocket className="h-4 w-4" />}
                  title={status !== 'ALL' || repoId !== 'ALL' ? '没有符合条件的版本' : '还没有发布记录'}
                  description="在主干推送规范 Tag、或发布 release / hotfix 分支后，版本与需求清单会自动生成。"
                  action={
                    <Button size="sm" onClick={() => ws.setView('sandbox')}>
                      去模拟器发布一个版本
                    </Button>
                  }
                />
              ) : null}
            </div>
          )}
        </div>
      </div>

      <LazyRollbackDialog release={rollbackTarget} onClose={() => setRollbackTarget(null)} />
    </div>
  );
}
