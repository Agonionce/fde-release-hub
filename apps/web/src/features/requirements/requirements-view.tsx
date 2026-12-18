import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGrid, LoaderCircle, Plus, RotateCcw, Search, Table2, X } from 'lucide-react';
import type { ListRequirementsQuery, RequirementStatus } from '@fde/shared';
import { Button } from '../../components/ui/button';
import { EmptyState, ErrorState } from '../../components/ui/feedback';
import { SegmentedControl, Select } from '../../components/ui/form';
import { apiClient } from '../../lib/api-client';
import { STATUS_ORDER } from '../../lib/presentation';
import { useFocusShortcut } from '../../lib/use-focus-shortcut';
import { useResource } from '../../lib/use-resource';
import { cn, getStatusLabel } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';
import { BusinessContext, PageHeader, SimulatorToggle } from '../shell/page-header';
import { CreateRequirementDialog } from './create-requirement-dialog';
import { KanbanBoard } from './kanban-board';
import { RequirementTable } from './requirement-table';

interface Filters {
  search: string;
  status: RequirementStatus | '';
  repoId: string;
  onlyAlerts: boolean;
}

const NO_FILTERS: Filters = { search: '', status: '', repoId: '', onlyAlerts: false };

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export function RequirementsView() {
  const ws = useWorkspace();
  const business = ws.activeBusiness;
  const businessId = ws.activeBusinessId;
  const [layout, setLayout] = useState<'board' | 'table'>('board');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [createOpen, setCreateOpen] = useState(false);
  const search = useDebounced(filters.search.trim(), 220);
  const searchRef = useRef<HTMLInputElement>(null);
  useFocusShortcut('/', searchRef);

  useEffect(() => {
    setFilters(NO_FILTERS);
  }, [businessId]);

  const query = useMemo<ListRequirementsQuery>(
    () => ({
      status: filters.status || undefined,
      repoId: filters.repoId || undefined,
      search: search || undefined,
      onlyAlerts: filters.onlyAlerts || undefined,
    }),
    [filters.status, filters.repoId, filters.onlyAlerts, search]
  );

  const resource = useResource(
    businessId ? () => apiClient.listRequirements(businessId, query) : null,
    [ws.revision, JSON.stringify(query)],
    businessId ?? ''
  );

  // Until a business is selected (first load) there is nothing to show yet: keep skeletons, not an empty board.
  const loading = resource.loading || !businessId;
  const hasFilters = Boolean(filters.search || filters.status || filters.repoId || filters.onlyAlerts);
  const count = resource.data?.length ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="需求"
        actions={
          <>
            <SegmentedControl
              label="视图切换"
              value={layout}
              onChange={setLayout}
              options={[
                { value: 'board', label: <span className="hidden sm:inline">看板</span>, icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden /> },
                { value: 'table', label: <span className="hidden sm:inline">表格</span>, icon: <Table2 className="h-3.5 w-3.5" aria-hidden /> },
              ]}
            />
            <Button
              size="sm"
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              disabled={!business}
              onClick={() => setCreateOpen(true)}
            >
              <span className="hidden sm:inline">新建需求</span>
            </Button>
            <SimulatorToggle />
          </>
        }
      />
      <BusinessContext onShowAlerts={() => setFilters((f) => ({ ...f, onlyAlerts: true }))} />

      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2 sm:px-4" role="search">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            aria-label="搜索需求"
            aria-keyshortcuts="/"
            className="field-input peer h-7 py-1 pl-8 pr-7 text-xs"
            placeholder="搜索编号、标题、负责人、分支、版本"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                if (filters.search) setFilters({ ...filters, search: '' });
                e.currentTarget.blur();
              }
            }}
          />
          {filters.search ? null : (
            <kbd
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-canvas px-1 font-mono text-2xs leading-4 text-ink-3 peer-focus:hidden"
              title="按 / 聚焦搜索"
            >
              /
            </kbd>
          )}
        </div>
        <Select
          aria-label="按状态筛选"
          className="w-[120px] [&_select]:h-7 [&_select]:py-1 [&_select]:text-xs"
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value as Filters['status'] })}
        >
          <option value="">全部状态</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {getStatusLabel(s)}
            </option>
          ))}
        </Select>
        <Select
          aria-label="按仓库筛选"
          className="w-[160px] [&_select]:h-7 [&_select]:py-1 [&_select]:text-xs"
          value={filters.repoId}
          onChange={(e) => setFilters({ ...filters, repoId: e.target.value })}
        >
          <option value="">全部仓库</option>
          {business?.repositories.map((repo) => (
            <option key={repo.id} value={repo.id}>
              {repo.name}
            </option>
          ))}
        </Select>
        <button
          type="button"
          aria-pressed={filters.onlyAlerts}
          onClick={() => setFilters({ ...filters, onlyAlerts: !filters.onlyAlerts })}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150',
            filters.onlyAlerts ? 'border-alert bg-alert-soft text-alert-ink' : 'border-line-strong bg-surface text-ink-2 hover:border-ink-4'
          )}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          仅回滚告警
        </button>
        {hasFilters ? (
          <Button size="xs" variant="ghost" icon={<X className="h-3 w-3" />} onClick={() => setFilters(NO_FILTERS)}>
            清除筛选
          </Button>
        ) : null}
        <span className="ml-auto inline-flex items-center gap-1.5 text-2xs text-ink-3" aria-live="polite">
          {resource.refreshing ? <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden /> : null}
          {loading ? '加载中…' : `${count} 个需求`}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {resource.error && !resource.data ? (
          <div className="p-4">
            <ErrorState error={resource.error} onRetry={resource.reload} title="需求列表加载失败" />
          </div>
        ) : !loading && count === 0 && layout === 'table' ? (
          <EmptyState
            icon={<Search className="h-4 w-4" />}
            title={hasFilters ? '没有符合筛选条件的需求' : '还没有需求'}
            description={
              hasFilters
                ? '调整或清除筛选条件后再试。'
                : '新建需求，或在模拟器中推送一个带需求编号的分支 / MR，平台会自动建档。'
            }
            action={
              hasFilters ? (
                <Button size="sm" onClick={() => setFilters(NO_FILTERS)}>
                  清除筛选
                </Button>
              ) : (
                <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
                  新建需求
                </Button>
              )
            }
          />
        ) : layout === 'board' ? (
          <KanbanBoard requirements={resource.data} loading={loading} flashes={ws.flashes} onOpen={ws.openRequirement} dense={ws.simulatorOpen} />
        ) : (
          <RequirementTable requirements={resource.data} loading={loading} flashes={ws.flashes} onOpen={ws.openRequirement} />
        )}
      </div>

      {business ? <CreateRequirementDialog open={createOpen} onClose={() => setCreateOpen(false)} business={business} /> : null}
    </div>
  );
}
