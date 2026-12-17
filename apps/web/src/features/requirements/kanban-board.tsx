import { REQUIREMENT_STATUS_META, type RequirementSummary } from '@fde/shared';
import { StatusDot } from '../../components/domain/badges';
import { STATUS_ORDER } from '../../lib/presentation';
import { cn, getStatusLabel } from '../../lib/utils';
import { RequirementCard, RequirementCardSkeleton } from './requirement-card';

export function KanbanBoard({
  requirements,
  loading,
  flashes,
  onOpen,
  dense = false,
}: {
  requirements: RequirementSummary[] | undefined;
  loading: boolean;
  flashes: ReadonlyMap<string, number>;
  onOpen: (id: string) => void;
  /** Narrower columns while the simulator is docked beside the board. */
  dense?: boolean;
}) {
  return (
    <div className="flex h-full min-h-[420px] snap-x gap-2.5 overflow-x-auto p-3 sm:p-4" role="list" aria-label="需求看板">
      {STATUS_ORDER.map((status) => {
        const items = requirements?.filter((r) => r.status === status) ?? [];
        const meta = REQUIREMENT_STATUS_META[status];
        return (
          <section
            key={status}
            role="listitem"
            aria-label={`${meta.label}（${items.length}）`}
            className={cn('flex flex-1 basis-0 snap-start scroll-ml-3 flex-col rounded-xl bg-rail/70', dense ? 'min-w-[168px]' : 'min-w-[184px]')}
          >
            <header className="flex items-center gap-2 px-3 pb-2 pt-3" title={meta.description}>
              <StatusDot status={status} />
              <h2 className="text-sm font-semibold text-ink">{getStatusLabel(status)}</h2>
              <span className="text-xs tabular-nums text-ink-3">{loading ? '–' : items.length}</span>
            </header>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-2 pb-2">
              {loading ? (
                <>
                  <RequirementCardSkeleton />
                  {status !== 'RELEASED' ? <RequirementCardSkeleton /> : null}
                </>
              ) : items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line-strong/80 px-3 py-4 text-center">
                  <p className="text-xs font-medium text-ink-3">暂无需求</p>
                  <p className="mt-1 text-2xs leading-4 text-ink-3">{meta.description}</p>
                </div>
              ) : (
                items.map((req) => (
                  <RequirementCard
                    key={`${req.id}-${flashes.get(req.id) ?? 0}`}
                    requirement={req}
                    flashing={flashes.has(req.id)}
                    onOpen={() => onOpen(req.id)}
                    dense={dense}
                  />
                ))
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
