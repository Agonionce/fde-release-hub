import { aggregateRequirementStatus, REQUIREMENT_STATUS_META, type RequirementRepoTrackSummary } from '@fde/shared';
import { STATUS_ORDER, STATUS_TONE } from '../../lib/presentation';
import { cn, getStatusLabel } from '../../lib/utils';

/**
 * Plank Gauge — the workspace's signature visual.
 *
 * Each linked repository is drawn as one five-step plank (开发中 → 已发布). A vertical waterline
 * marks the shortest plank, i.e. the requirement's aggregated status under the
 * `aggregateRequirementStatus` shortest-plank rule, so the reader sees *which repo* holds the
 * requirement back rather than being told a single status.
 */

export function releasedRatio(tracks: readonly RequirementRepoTrackSummary[]): { released: number; total: number } {
  return { released: tracks.filter((t) => t.status === 'RELEASED').length, total: tracks.length };
}

export function trackSummaryText(tracks: readonly RequirementRepoTrackSummary[]): string {
  return tracks.map((t) => `${t.repoName}: ${getStatusLabel(t.status)}`).join(' · ');
}

function Segments({ track, tall }: { track: RequirementRepoTrackSummary; tall: boolean }) {
  const rank = REQUIREMENT_STATUS_META[track.status].rank;
  const tone = STATUS_TONE[track.status];
  return (
    <div className="grid grid-cols-5 gap-[2px]" aria-hidden>
      {STATUS_ORDER.map((status, index) => {
        const step = index + 1;
        const filled = step <= rank;
        const rollbackSlot = Boolean(track.rollbackInfo) && step === 5;
        return (
          <span
            key={status}
            className={cn(
              'block rounded-[2px]',
              tall ? 'h-1.5' : 'h-1',
              filled ? tone.solid : 'bg-line',
              rollbackSlot && 'border border-dashed border-alert bg-alert-soft'
            )}
          />
        );
      })}
    </div>
  );
}

export function PlankGauge({
  tracks,
  variant = 'card',
  className,
}: {
  tracks: readonly RequirementRepoTrackSummary[];
  /** `dense` drops the per-row status text so the five-step plank keeps its width in narrow cards. */
  variant?: 'card' | 'dense' | 'detail';
  className?: string;
}) {
  if (tracks.length === 0) {
    return <p className={cn('text-2xs text-ink-3', className)}>尚未关联仓库，等待首个 Git 事件</p>;
  }

  const { status: aggregate } = aggregateRequirementStatus(tracks);
  const minRank = REQUIREMENT_STATUS_META[aggregate].rank;
  const multi = tracks.length > 1;
  const uneven = multi && tracks.some((t) => t.status !== aggregate);
  const detail = variant === 'detail';
  const dense = variant === 'dense';
  const { released, total } = releasedRatio(tracks);

  return (
    <div
      className={cn('min-w-0', className)}
      role="img"
      aria-label={`仓库轨迹：${trackSummaryText(tracks)}；整体 ${getStatusLabel(aggregate)}（${released}/${total} 仓已发布）`}
    >
      {detail ? (
        <div className="mb-1.5 grid grid-cols-[minmax(0,120px)_1fr_88px] gap-x-3 text-2xs text-ink-3">
          <span>仓库</span>
          <div className="grid grid-cols-5 gap-[2px]">
            {STATUS_ORDER.map((s) => (
              <span key={s} className={cn('truncate', REQUIREMENT_STATUS_META[s].rank === minRank && uneven && 'font-semibold text-ink')}>
                {getStatusLabel(s)}
              </span>
            ))}
          </div>
          <span className="text-right">轨迹状态</span>
        </div>
      ) : null}
      <div
        className={cn(
          'relative grid items-center',
          detail
            ? 'grid-cols-[minmax(0,120px)_1fr_88px] gap-x-3 gap-y-2'
            : dense
              ? 'grid-cols-[minmax(0,60px)_1fr] gap-x-2 gap-y-1.5'
              : 'grid-cols-[minmax(0,64px)_1fr_auto] gap-x-2 gap-y-1'
        )}
        style={{ gridTemplateRows: `repeat(${tracks.length}, auto)` }}
      >
        {tracks.map((track, index) => {
          const limiting = uneven && track.status === aggregate;
          const row = index + 1;
          return (
            <div key={track.id} className="contents">
              <span
                style={{ gridRow: row, gridColumn: 1 }}
                className={cn(
                  'truncate font-mono text-2xs',
                  limiting ? 'font-semibold text-ink' : 'text-ink-3',
                  detail && 'text-xs'
                )}
                title={`${track.repoName}：${getStatusLabel(track.status)}`}
              >
                {track.repoName}
              </span>
              <div style={{ gridRow: row, gridColumn: 2 }} title={`${track.repoName}：${getStatusLabel(track.status)}`}>
                <Segments track={track} tall={detail || dense} />
              </div>
              {dense ? null : (
              <span
                style={{ gridRow: row, gridColumn: 3 }}
                className={cn(
                  'whitespace-nowrap text-right text-2xs',
                  track.rollbackInfo ? 'font-medium text-alert-ink' : limiting || !uneven ? STATUS_TONE[track.status].text : 'text-ink-3',
                  detail && 'text-xs'
                )}
              >
                {getStatusLabel(track.status)}
                {track.rollbackInfo ? ' · 回滚' : ''}
              </span>
              )}
            </div>
          );
        })}
        {uneven ? (
          <div
            aria-hidden
            className="pointer-events-none relative"
            style={{ gridColumn: 2, gridRow: `1 / span ${tracks.length}`, alignSelf: 'stretch' }}
          >
            <div className="absolute inset-0 grid grid-cols-5 gap-[2px]">
              <span
                className="relative -my-1"
                style={{ gridColumn: minRank }}
              >
                <span className="absolute inset-y-0 -right-[2px] w-[2px] rounded-full bg-ink/70" />
              </span>
            </div>
          </div>
        ) : null}
      </div>
      {multi ? (
        <p className={cn('mt-1.5 text-2xs text-ink-3', detail && 'mt-2 text-xs')}>
          <span className="font-medium text-ink-2 tabular-nums">
            {released}/{total}
          </span>{' '}
          仓已发布
          {uneven ? (
            <>
              {' · '}最短板 <span className="whitespace-nowrap font-mono text-ink-2">{tracks.filter((t) => t.status === aggregate).map((t) => t.repoName).join('、')}</span>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
