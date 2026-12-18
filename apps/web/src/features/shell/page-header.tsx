import type { ReactNode } from 'react';
import { ChevronRight, GitMerge, Menu, PanelRightOpen, RotateCcw } from 'lucide-react';
import { BusinessTile, WorkflowModeBadge } from '../../components/domain/badges';
import { Button, IconButton } from '../../components/ui/button';
import { Banner, Skeleton } from '../../components/ui/feedback';
import { ThemeCycleButton, ThemeSwitcher } from '../../components/ui/theme-switcher';
import { cn } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';

export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  const ws = useWorkspace();
  const business = ws.activeBusiness;
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 sm:px-4">
      <IconButton label="打开导航" className="lg:hidden" onClick={() => ws.setNavOpen(true)}>
        <Menu className="h-4 w-4" />
      </IconButton>
      <div className="flex min-w-0 items-center gap-1.5 text-sm">
        {business ? (
          <>
            <BusinessTile businessKey={business.key} size="sm" />
            <span className="hidden truncate text-ink-2 sm:inline">{business.name}</span>
            <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-ink-4 sm:inline" aria-hidden />
          </>
        ) : (
          <Skeleton className="h-4 w-28" />
        )}
        <h1 className="truncate font-semibold text-ink">{title}</h1>
      </div>
      <div className="ml-auto flex items-center gap-2">
        {actions}
        <span className="hidden h-5 w-px bg-line sm:block" aria-hidden />
        <ThemeSwitcher className="hidden sm:inline-flex" />
        <ThemeCycleButton className="sm:hidden" />
      </div>
    </header>
  );
}

export function SimulatorToggle() {
  const ws = useWorkspace();
  return (
    <Button
      size="sm"
      variant={ws.simulatorOpen ? 'primary' : 'secondary'}
      aria-pressed={ws.simulatorOpen}
      icon={<PanelRightOpen className="h-3.5 w-3.5" />}
      onClick={() => ws.setSimulatorOpen(!ws.simulatorOpen)}
    >
      <span className="hidden sm:inline">模拟器</span>
    </Button>
  );
}

/**
 * Business context strip: description, mode badges, inline stats, and risk banners
 * (rollback alerts, pending back-merges) that must never be buried.
 */
export function BusinessContext({ onShowAlerts }: { onShowAlerts?: () => void }) {
  const ws = useWorkspace();
  const business = ws.activeBusiness;
  if (!business) {
    return (
      <div className="space-y-2 border-b border-line bg-surface px-4 py-3">
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    );
  }
  const modes = [...new Set(business.repositories.map((r) => r.workflowMode))];
  const backMerge = business.repositories.filter((r) => r.needsBackMerge);
  const stats: Array<{ label: string; value: number; tone?: string }> = [
    { label: '需求', value: business.requirementCount },
    { label: '已发布', value: business.releasedRequirementCount },
    { label: '仓库', value: business.repoCount },
    { label: '回滚告警', value: business.rollbackAlertCount, tone: business.rollbackAlertCount > 0 ? 'text-alert-ink' : undefined },
  ];

  return (
    <div className="border-b border-line bg-surface px-3 pb-3 pt-2.5 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {modes.map((mode) => (
            <WorkflowModeBadge key={mode} mode={mode} />
          ))}
          <p className="min-w-0 truncate text-xs text-ink-3" title={business.description}>
            {business.description || '暂无业务描述'}
          </p>
        </div>
        <dl className="flex shrink-0 items-center gap-4">
          {stats.map((s) => (
            <div key={s.label} className="flex items-baseline gap-1.5">
              <dt className="text-2xs text-ink-3">{s.label}</dt>
              <dd className={cn('text-sm font-semibold tabular-nums text-ink', s.tone)}>{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {business.rollbackAlertCount > 0 || backMerge.length > 0 ? (
        <div className="mt-2.5 space-y-2">
          {business.rollbackAlertCount > 0 ? (
            <Banner
              tone="alert"
              icon={<RotateCcw className="h-4 w-4" />}
              title={`${business.rollbackAlertCount} 个需求因版本回滚待重发`}
              actions={
                onShowAlerts ? (
                  <Button size="xs" variant="danger-soft" onClick={onShowAlerts}>
                    只看告警需求
                  </Button>
                ) : null
              }
            >
              已从「已发布」退回「已合入」，请通过 Hotfix 或下个版本重新发布。
            </Banner>
          ) : null}
          {backMerge.length > 0 ? (
            <Banner
              tone="debt"
              icon={<GitMerge className="h-4 w-4" />}
              title={`${backMerge.map((r) => r.name).join('、')} 待反合至 ${backMerge[0]!.workflowConfig.trunkBranch}`}
            >
              稳定分支 {backMerge[0]!.workflowConfig.stableBranch} 上有发布 / Hotfix 提交尚未同步回开发主干，反合 MR 不会改变需求状态。
            </Banner>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
