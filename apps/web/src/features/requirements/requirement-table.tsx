import type { RequirementSummary } from '@fde/shared';
import { Avatar, PriorityTag, RollbackBadge, StatusDot, StatusPill, VersionPill } from '../../components/domain/badges';
import { releasedRatio } from '../../components/domain/plank-gauge';
import { Skeleton } from '../../components/ui/feedback';
import { STATUS_TONE } from '../../lib/presentation';
import { cn, formatRelativeTime, getStatusLabel } from '../../lib/utils';

export function RequirementTable({
  requirements,
  loading,
  flashes,
  onOpen,
}: {
  requirements: RequirementSummary[] | undefined;
  loading: boolean;
  flashes: ReadonlyMap<string, number>;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="p-3 sm:p-4">
      <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
        <table className="w-full min-w-[960px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-[1] bg-canvas text-2xs text-ink-3">
            <tr className="border-b border-line">
              <th scope="col" className="w-[34%] px-3 py-2 font-medium">需求</th>
              <th scope="col" className="w-[10%] px-3 py-2 font-medium">整体状态</th>
              <th scope="col" className="w-[24%] px-3 py-2 font-medium">仓库轨迹（木桶最短板）</th>
              <th scope="col" className="w-[18%] px-3 py-2 font-medium">线上版本</th>
              <th scope="col" className="w-[8%] px-3 py-2 font-medium">负责人</th>
              <th scope="col" className="w-[6%] px-3 py-2 text-right font-medium">更新</th>
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-line last:border-0">
                    {Array.from({ length: 6 }).map((__, j) => (
                      <td key={j} className="px-3 py-3">
                        <Skeleton className={j === 0 ? 'w-4/5' : 'w-2/3'} />
                      </td>
                    ))}
                  </tr>
                ))
              : requirements?.map((req) => {
                  const { released, total } = releasedRatio(req.tracks);
                  return (
                    <tr
                      key={`${req.id}-${flashes.get(req.id) ?? 0}`}
                      onClick={() => onOpen(req.id)}
                      className={cn(
                        'cursor-pointer border-b border-line align-top transition-colors duration-150 last:border-0 hover:bg-canvas',
                        req.hasRollbackAlert && 'bg-alert-soft/40',
                        flashes.has(req.id) && 'animate-flash-ring'
                      )}
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-2xs font-medium text-ink-3">{req.key}</span>
                          <PriorityTag priority={req.priority} />
                          {req.hasRollbackAlert ? <RollbackBadge /> : null}
                        </div>
                        <button
                          type="button"
                          className="mt-0.5 block max-w-full truncate text-left font-medium text-ink hover:text-brand"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpen(req.id);
                          }}
                        >
                          {req.title}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusPill status={req.status} />
                        {total > 1 ? (
                          <p className="mt-1 text-2xs tabular-nums text-ink-3">
                            {released}/{total} 仓已发布
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5">
                        {req.tracks.length === 0 ? (
                          <span className="text-2xs text-ink-3">未关联仓库</span>
                        ) : (
                          <ul className="flex flex-wrap gap-1">
                            {req.tracks.map((t) => {
                              const limiting = total > 1 && t.status === req.status && req.tracks.some((x) => x.status !== req.status);
                              return (
                                <li
                                  key={t.id}
                                  className={cn(
                                    'inline-flex h-5 items-center gap-1 rounded border px-1.5 text-2xs',
                                    limiting ? 'border-ink/25 bg-surface font-semibold' : 'border-line bg-surface',
                                    t.rollbackInfo && 'border-alert-line'
                                  )}
                                  title={limiting ? '最短板仓库' : undefined}
                                >
                                  <StatusDot status={t.status} className="h-1.5 w-1.5" />
                                  <span className="font-mono text-ink-2">{t.repoName}</span>
                                  <span className={STATUS_TONE[t.status].text}>{getStatusLabel(t.status)}</span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {req.publishedVersions.map((v) => (
                            <VersionPill key={v.releaseId} repoName={v.repoName} version={v.version} />
                          ))}
                          {req.tracks
                            .filter((t) => t.rollbackInfo)
                            .map((t) => (
                              <VersionPill key={`rb-${t.id}`} repoName={t.repoName} version={t.rollbackInfo!.rolledBackFromVersion} variant="rolled-back" />
                            ))}
                          {req.publishedVersions.length === 0 && !req.hasRollbackAlert ? <span className="text-2xs text-ink-3">—</span> : null}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
                          <Avatar name={req.owner} />
                          <span className="truncate">{req.owner}</span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-2xs tabular-nums text-ink-3">
                        {formatRelativeTime(req.updatedAt)}
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
