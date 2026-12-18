import { lazy, Suspense, useState } from 'react';
import { FlaskConical, GitBranch, Plus, Rocket, RotateCcw, SquareKanban } from 'lucide-react';
import type { BusinessDetail } from '@fde/shared';
import { BusinessTile, WorkflowModeBadge } from '../../components/domain/badges';
import { LogoMark } from '../../components/domain/logo';
import { Skeleton, ErrorState } from '../../components/ui/feedback';
import { ThemeCycleButton, ThemeSwitcher } from '../../components/ui/theme-switcher';
import { WORKFLOW_MODE_META } from '../../lib/presentation';
import { cn } from '../../lib/utils';
import { useWorkspace, type WorkspaceView } from '../../state/workspace';
const loadOnboarding = () => import('./onboarding-dialog');
const OnboardingDialog = lazy(() => loadOnboarding().then((m) => ({ default: m.OnboardingDialog })));
/** Warm the wizard chunk on hover/focus so the dialog opens instantly. */
const preloadOnboarding = () => void loadOnboarding();

const NAV: Array<{ view: WorkspaceView; label: string; icon: typeof SquareKanban; hint: string }> = [
  { view: 'requirements', label: '需求', icon: SquareKanban, hint: '需求全生命周期与版本溯源' },
  { view: 'releases', label: '版本发布', icon: Rocket, hint: '版本发布中心与 Release Notes' },
  { view: 'sandbox', label: '模拟沙盒', icon: FlaskConical, hint: 'Git Webhook 模拟器与飞书消息预览' },
];

function BusinessRow({ business, active, onSelect }: { business: BusinessDetail; active: boolean; onSelect: () => void }) {
  const modes = [...new Set(business.repositories.map((r) => r.workflowMode))];
  const backMergeRepos = business.repositories.filter((r) => r.needsBackMerge);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'group w-full rounded-lg px-2 py-2 text-left transition-colors duration-150',
        active ? 'bg-surface shadow-card ring-1 ring-line' : 'hover:bg-rail-hover'
      )}
    >
      <div className="flex items-center gap-2">
        <BusinessTile businessKey={business.key} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium text-ink">{business.name}</span>
            {business.rollbackAlertCount > 0 ? (
              <span
                className="ml-auto inline-flex h-4 shrink-0 items-center gap-0.5 rounded-full bg-alert px-1.5 text-[10px] font-semibold text-white"
                title={`${business.rollbackAlertCount} 个需求因版本回滚待重发`}
              >
                <RotateCcw className="h-2.5 w-2.5" aria-hidden />
                {business.rollbackAlertCount}
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-2xs text-ink-3">
            <span className="font-mono font-medium text-ink-2">{business.key}</span>
            <span aria-hidden>·</span>
            <span className="tabular-nums">
              {business.releasedRequirementCount}/{business.requirementCount} 已发布
            </span>
          </div>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-9">
        {modes.map((mode) => (
          <WorkflowModeBadge key={mode} mode={mode} compact />
        ))}
        {modes.length === 0 ? <span className="text-2xs text-ink-3">未绑定仓库</span> : null}
        {backMergeRepos.length > 0 ? (
          <span
            className="inline-flex h-5 items-center gap-1 rounded border border-debt-line bg-debt-soft px-1.5 text-2xs font-medium text-debt-ink"
            title={`${backMergeRepos.map((r) => r.name).join('、')} 待反合至 ${backMergeRepos[0]?.workflowConfig.trunkBranch ?? 'develop'}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-debt" aria-hidden />
            待反合 {backMergeRepos.length}
          </span>
        ) : null}
      </div>
    </button>
  );
}

/**
 * Icon rail used while the simulator is docked, so the board keeps all five columns on screen.
 */
function CollapsedRail({ onOnboard }: { onOnboard: () => void }) {
  const ws = useWorkspace();
  return (
    <div className="flex h-full flex-col items-center">
      <div className="flex h-12 shrink-0 items-center">
        <LogoMark className="h-6 w-6" />
      </div>
      <nav aria-label="工作台视图" className="flex flex-col items-center gap-1 pb-3">
        {NAV.map(({ view, label, icon: Icon }) => {
          const active = ws.view === view;
          return (
            <button
              key={view}
              type="button"
              aria-label={label}
              title={label}
              aria-current={active ? 'page' : undefined}
              onClick={() => ws.setView(view)}
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-150',
                active ? 'bg-rail-active text-brand' : 'text-ink-3 hover:bg-rail-hover hover:text-ink'
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          );
        })}
      </nav>
      <div className="mb-2 h-px w-8 bg-line" aria-hidden />
      <div className="flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-y-auto py-1" aria-label="业务线">
        {ws.businesses?.map((business) => {
          const active = business.id === ws.activeBusinessId;
          const debt = business.repositories.some((r) => r.needsBackMerge);
          return (
            <button
              key={business.id}
              type="button"
              aria-label={`${business.name}（${business.key}）`}
              title={`${business.name} · ${business.releasedRequirementCount}/${business.requirementCount} 已发布`}
              aria-current={active ? 'true' : undefined}
              onClick={() => ws.selectBusiness(business.id)}
              className={cn('relative rounded-lg p-1 transition-colors duration-150', active ? 'bg-surface shadow-card ring-1 ring-line' : 'hover:bg-rail-hover')}
            >
              <BusinessTile businessKey={business.key} />
              {business.rollbackAlertCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-alert px-0.5 text-[9px] font-semibold text-white ring-2 ring-rail">
                  {business.rollbackAlertCount}
                </span>
              ) : debt ? (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-debt ring-2 ring-rail" aria-hidden />
              ) : null}
            </button>
          );
        })}
        <button
          type="button"
          aria-label="新建业务快捷接入"
          title="新建业务快捷接入"
          onClick={onOnboard}
          onMouseEnter={preloadOnboarding}
          onFocus={preloadOnboarding}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-dashed border-line-strong text-ink-3 transition-colors duration-150 hover:border-brand hover:text-brand"
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1 border-t border-line py-2">
        <ThemeCycleButton />
        <span
          className={cn('h-1.5 w-1.5 rounded-full', ws.apiMode === 'mock' ? 'bg-st-test' : 'bg-st-rel')}
          title={ws.apiMode === 'mock' ? '本地 Mock 引擎' : '已连接后端 /api'}
          aria-hidden
        />
      </div>
    </div>
  );
}

export function Sidebar() {
  const ws = useWorkspace();
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  const content = (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 px-4">
        <LogoMark className="h-6 w-6" />
        <span className="text-[15px] font-semibold tracking-tight text-ink">FDE Release Hub</span>
      </div>

      <nav aria-label="工作台视图" className="space-y-0.5 px-2 pb-3">
        {NAV.map(({ view, label, icon: Icon, hint }) => {
          const active = ws.view === view;
          return (
            <button
              key={view}
              type="button"
              title={hint}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                ws.setView(view);
                ws.setNavOpen(false);
              }}
              className={cn(
                'flex h-8 w-full items-center gap-2 rounded-md px-2 text-sm transition-colors duration-150',
                active ? 'bg-rail-active font-medium text-ink' : 'text-ink-2 hover:bg-rail-hover hover:text-ink'
              )}
            >
              <Icon className={cn('h-4 w-4', active ? 'text-brand' : 'text-ink-3')} aria-hidden />
              {label}
            </button>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <div className="flex items-center justify-between px-2 pb-1.5 pt-2">
          <h2 className="text-2xs font-medium text-ink-3">业务线</h2>
          {ws.businesses ? <span className="text-2xs tabular-nums text-ink-3">{ws.businesses.length}</span> : null}
        </div>
        {ws.businessesLoading ? (
          <div className="space-y-2 px-2 py-1" aria-label="正在加载业务线">
            {[0, 1].map((i) => (
              <div key={i} className="space-y-2 rounded-lg py-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : ws.businessesError ? (
          <ErrorState error={ws.businessesError} onRetry={ws.reloadBusinesses} className="mx-1" />
        ) : (
          <div className="space-y-1">
            {ws.businesses?.map((business) => (
              <BusinessRow
                key={business.id}
                business={business}
                active={business.id === ws.activeBusinessId}
                onSelect={() => ws.selectBusiness(business.id)}
              />
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setOnboardingOpen(true)}
          onMouseEnter={preloadOnboarding}
          onFocus={preloadOnboarding}
          className="mt-1 flex h-8 w-full items-center gap-2 rounded-md border border-dashed border-line-strong px-2 text-sm text-ink-2 transition-colors duration-150 hover:border-brand hover:bg-surface hover:text-brand"
        >
          <Plus className="h-4 w-4" aria-hidden />
          新建业务快捷接入
        </button>

        {ws.activeBusiness ? (
          <section aria-label={`${ws.activeBusiness.name}的仓库`} className="mt-5">
            <h2 className="px-2 pb-1.5 text-2xs font-medium text-ink-3">
              仓库 · <span className="font-mono">{ws.activeBusiness.key}</span>
            </h2>
            <ul className="space-y-0.5">
              {ws.activeBusiness.repositories.map((repo) => (
                <li key={repo.id} className="rounded-md px-2 py-1.5">
                  <div className="flex items-center gap-1.5">
                    <GitBranch className="h-3.5 w-3.5 shrink-0 text-ink-4" aria-hidden />
                    <span className="truncate font-mono text-xs text-ink">{repo.name}</span>
                    <span className="ml-auto shrink-0 text-2xs text-ink-3" title={WORKFLOW_MODE_META[repo.workflowMode].hint}>
                      {WORKFLOW_MODE_META[repo.workflowMode].short}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 pl-5 text-2xs">
                    <span className="text-ink-3">线上</span>
                    <span className="truncate font-mono text-ink-2">{repo.latestPublishedVersion ?? '未发布'}</span>
                  </div>
                  {repo.needsBackMerge ? (
                    <p className="mt-1 flex items-center gap-1 pl-5 text-2xs font-medium text-debt-ink">
                      <span className="h-1.5 w-1.5 rounded-full bg-debt" aria-hidden />
                      待反合至 {repo.workflowConfig.trunkBranch}
                    </p>
                  ) : null}
                </li>
              ))}
              {ws.activeBusiness.repositories.length === 0 ? (
                <li className="px-2 py-1 text-2xs text-ink-3">尚未绑定仓库</li>
              ) : null}
            </ul>
          </section>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-line py-2 pl-4 pr-2.5 text-2xs text-ink-3">
        <span
          className="inline-flex min-w-0 items-center gap-1.5"
          title={ws.apiMode === 'mock' ? '本地 Mock 引擎（VITE_API_MOCK=true）' : '已连接后端 /api'}
        >
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', ws.apiMode === 'mock' ? 'bg-st-test' : 'bg-st-rel')} aria-hidden />
          <span className="truncate">{ws.apiMode === 'mock' ? '本地 Mock 引擎' : '已连接后端 /api'}</span>
        </span>
        <ThemeSwitcher label="侧栏主题切换" size="sm" className="ml-auto" />
      </div>
    </div>
  );

  const collapsed = ws.simulatorOpen && ws.view !== 'sandbox';

  return (
    <>
      <aside
        className={cn(
          'hidden shrink-0 border-r border-line bg-rail transition-[width] duration-200 lg:block',
          collapsed ? 'w-[60px]' : 'w-[248px]'
        )}
      >
        {collapsed ? <CollapsedRail onOnboard={() => setOnboardingOpen(true)} /> : content}
      </aside>
      {ws.navOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in scrim" onMouseDown={() => ws.setNavOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-[264px] animate-sheet-in border-r border-line bg-rail shadow-overlay">{content}</aside>
        </div>
      ) : null}
      {onboardingOpen ? (
        <Suspense fallback={null}>
          <OnboardingDialog open onClose={() => setOnboardingOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
}
