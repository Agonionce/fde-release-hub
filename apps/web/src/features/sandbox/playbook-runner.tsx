import { useEffect, useState } from 'react';
import { Braces, Check, ChevronDown, CircleX, FastForward, LoaderCircle, Play, RotateCcw, Square, Undo2 } from 'lucide-react';
import type { DemoPlaybook, PlaybookStep } from '@fde/shared';
import { BusinessTile, StatusPill } from '../../components/domain/badges';
import { Button } from '../../components/ui/button';
import { Banner, EmptyState, ErrorState, Skeleton } from '../../components/ui/feedback';
import { Select } from '../../components/ui/form';
import { cn } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';
import { usePlaybookRunner, type StepRun } from './playbook-runner-context';

/** Two-click confirm for the demo reset (it wipes every local change). */
export function ResetDemoButton({ size = 'sm' }: { size?: 'xs' | 'sm' }) {
  const runner = usePlaybookRunner();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      size={size}
      variant={armed ? 'danger' : 'secondary'}
      loading={runner.resetting}
      icon={<Undo2 className="h-3.5 w-3.5" />}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          return;
        }
        setArmed(false);
        void runner.resetDemo();
      }}
    >
      {armed ? '再次点击确认重置' : '重置演示环境'}
    </Button>
  );
}

function actionLabel(step: PlaybookStep): string {
  return step.action.kind === 'WEBHOOK' ? step.action.event.eventType : 'release.rollback';
}

function StepMarker({ run, number }: { run?: StepRun; number: number }) {
  const status = run?.status ?? 'idle';
  return (
    <span
      className={cn(
        'relative z-[1] flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-2xs font-semibold tabular-nums',
        status === 'idle' && 'border-line-strong bg-surface text-ink-3',
        status === 'running' && 'border-brand bg-brand-soft text-brand',
        status === 'success' && 'border-st-rel bg-st-rel text-white',
        status === 'error' && 'border-alert bg-alert text-white'
      )}
    >
      {status === 'running' ? (
        <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-label="执行中" />
      ) : status === 'success' ? (
        <Check className="h-3.5 w-3.5" aria-label="已完成" />
      ) : status === 'error' ? (
        <CircleX className="h-3.5 w-3.5" aria-label="失败" />
      ) : (
        number
      )}
    </span>
  );
}

function StepItem({
  playbook,
  step,
  run,
  isNext,
  isLast,
  compact,
  disabled,
}: {
  playbook: DemoPlaybook;
  step: PlaybookStep;
  run?: StepRun;
  isNext: boolean;
  isLast: boolean;
  compact: boolean;
  disabled: boolean;
}) {
  const runner = usePlaybookRunner();
  const [payloadOpen, setPayloadOpen] = useState(false);
  const payload = step.action.kind === 'WEBHOOK' ? step.action.event : step.action;
  const running = run?.status === 'running';

  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      {!isLast ? <span aria-hidden className="absolute left-[11px] top-6 h-[calc(100%-16px)] w-px bg-line" /> : null}
      <StepMarker run={run} number={step.stepNumber} />
      <div
        className={cn(
          'min-w-0 flex-1 rounded-lg border p-3 transition-colors duration-150',
          isNext ? 'border-brand/40 bg-surface shadow-raised' : 'border-line bg-surface',
          run?.status === 'error' && 'border-alert-line'
        )}
      >
        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink">{step.title}</p>
            {!compact ? <p className="mt-0.5 text-xs text-ink-3">{step.description}</p> : null}
          </div>
          <code className="shrink-0 rounded bg-rail px-1.5 py-0.5 font-mono text-2xs text-ink-2">{actionLabel(step)}</code>
        </div>
        <p className="mt-2 rounded-md bg-canvas px-2.5 py-1.5 text-xs text-ink-2">
          <span className="font-medium text-ink">预期：</span>
          {step.expectedOutcome}
        </p>

        {run?.status === 'success' ? (
          <div className="mt-2 space-y-1.5 rounded-md border border-st-rel/30 bg-st-rel-soft/60 px-2.5 py-2 text-xs" aria-live="polite">
            <p className="text-ink-2">{run.summary}</p>
            {run.affected && run.affected.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {run.affected.map((req) => (
                  <span key={req.id} className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5">
                    <span className="font-mono text-2xs text-ink-2">{req.key}</span>
                    <StatusPill status={req.status} />
                    {req.hasRollbackAlert ? <span className="text-2xs font-medium text-alert-ink">回滚告警</span> : null}
                  </span>
                ))}
              </div>
            ) : null}
            <p className="text-2xs text-ink-3">
              {run.releaseVersion ? `版本 ${run.releaseVersion} · ` : ''}飞书通知 {run.notificationCount ?? 0} 条
            </p>
          </div>
        ) : null}
        {run?.status === 'error' ? (
          <p className="mt-2 rounded-md bg-alert-soft px-2.5 py-1.5 text-xs text-alert-ink" role="alert">
            {run.error}
          </p>
        ) : null}

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={payloadOpen}
            onClick={() => setPayloadOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-2xs font-medium text-ink-3 hover:text-ink"
          >
            <Braces className="h-3 w-3" aria-hidden />
            Payload
            <ChevronDown className={cn('h-3 w-3 transition-transform duration-150', payloadOpen ? 'rotate-180' : '')} aria-hidden />
          </button>
          {isNext ? (
            <Button
              size="xs"
              variant="primary"
              className="ml-auto"
              loading={running}
              disabled={disabled}
              icon={<Play className="h-3 w-3" />}
              onClick={() => void runner.runStep(playbook, step)}
            >
              {run?.status === 'error' ? '重试此步' : '执行此步'}
            </Button>
          ) : null}
        </div>
        {payloadOpen ? <pre className="code-block mt-2 max-h-64">{JSON.stringify(payload, null, 2)}</pre> : null}
      </div>
    </li>
  );
}

export function PlaybookRunner({ compact = false }: { compact?: boolean }) {
  const ws = useWorkspace();
  const runner = usePlaybookRunner();
  const playbooks = runner.playbooks.data;

  if (runner.playbooks.loading) {
    return (
      <div className="space-y-3" aria-label="正在加载剧本">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (runner.playbooks.error) {
    return <ErrorState error={runner.playbooks.error} onRetry={runner.playbooks.reload} title="剧本加载失败" />;
  }
  if (!playbooks || playbooks.length === 0) {
    return <EmptyState title="暂无演示剧本" description="后端未提供 /api/simulator/playbooks 数据。" />;
  }

  const playbook = playbooks.find((p) => p.id === runner.selectedId) ?? playbooks[0]!;
  const runs = runner.runs[playbook.id] ?? {};
  const next = runner.nextStep(playbook);
  const done = playbook.steps.filter((s) => runs[s.stepNumber]?.status === 'success').length;
  const auto = runner.autoRunning === playbook.id;
  const anyRunning = playbook.steps.some((s) => runs[s.stepNumber]?.status === 'running') || runner.autoRunning !== null;
  const business = ws.businesses?.find((b) => b.id === playbook.businessId);

  return (
    <div className="space-y-4">
      {compact ? (
        <Select aria-label="选择剧本" value={playbook.id} onChange={(e) => runner.select(e.target.value)}>
          {playbooks.map((p) => (
            <option key={p.id} value={p.id}>
              {p.badge} · {p.title.replace(/^剧本 \d：/, '')}
            </option>
          ))}
        </Select>
      ) : (
        <div role="tablist" aria-label="演示剧本" className="grid gap-2 md:grid-cols-3">
          {playbooks.map((p) => {
            const selected = p.id === playbook.id;
            const pRuns = runner.runs[p.id] ?? {};
            const pDone = p.steps.filter((s) => pRuns[s.stepNumber]?.status === 'success').length;
            const pBiz = ws.businesses?.find((b) => b.id === p.businessId);
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => runner.select(p.id)}
                className={cn(
                  'rounded-lg border p-3 text-left transition-colors duration-150',
                  selected ? 'border-brand bg-surface ring-1 ring-brand' : 'border-line bg-surface hover:border-line-strong'
                )}
              >
                <span className="flex items-center gap-1.5">
                  <span className="rounded bg-brand-soft px-1.5 py-px text-2xs font-medium text-brand-ink">{p.badge}</span>
                  {pBiz ? <BusinessTile businessKey={pBiz.key} size="sm" /> : null}
                  <span className="ml-auto text-2xs tabular-nums text-ink-3">
                    {pDone}/{p.steps.length}
                  </span>
                </span>
                <span className="mt-1.5 line-clamp-2 block text-sm font-medium text-ink">{p.title.replace(/^剧本 \d：/, '')}</span>
                <span className="mt-2 block h-1 overflow-hidden rounded-full bg-line" aria-hidden>
                  <span className="block h-full rounded-full bg-st-rel transition-[width] duration-300" style={{ width: `${(pDone / p.steps.length) * 100}%` }} />
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div>
        {!compact ? <p className="text-sm text-ink-2">{playbook.description}</p> : null}
        {business && business.id !== ws.activeBusinessId ? (
          <Banner
            tone="info"
            className="mt-2"
            icon={<BusinessTile businessKey={business.key} size="sm" />}
            title={`作用于「${business.name}」`}
            actions={
              <Button size="xs" onClick={() => ws.selectBusiness(business.id)}>
                切换业务
              </Button>
            }
          >
            执行时会自动切换。
          </Banner>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {auto ? (
            <Button size="sm" variant="secondary" icon={<Square className="h-3 w-3" />} onClick={runner.stopAuto}>
              停止自动播放
            </Button>
          ) : (
            <>
              <Button
                size="sm"
                variant="primary"
                icon={<Play className="h-3.5 w-3.5" />}
                disabled={!next || anyRunning}
                onClick={() => next && void runner.runStep(playbook, next)}
              >
                {next ? `执行第 ${next.stepNumber} 步` : '剧本已完成'}
              </Button>
              <Button
                size="sm"
                icon={<FastForward className="h-3.5 w-3.5" />}
                disabled={!next || anyRunning}
                onClick={() => void runner.runAll(playbook)}
              >
                自动播放
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            disabled={done === 0 || anyRunning}
            onClick={() => runner.resetProgress(playbook.id)}
            title="仅清空本剧本的执行进度，不回滚数据"
          >
            清空进度
          </Button>
          <span className="ml-auto text-2xs tabular-nums text-ink-3">
            {done}/{playbook.steps.length} 步完成
          </span>
        </div>
        {done > 0 && next === undefined ? (
          <p className="mt-2 text-xs text-ink-3">想再演示一遍？先「重置演示环境」恢复初始数据，再清空进度。</p>
        ) : null}
      </div>

      <ol aria-label="剧本步骤">
        {playbook.steps.map((step, index) => (
          <StepItem
            key={step.stepNumber}
            playbook={playbook}
            step={step}
            run={runs[step.stepNumber]}
            isNext={next?.stepNumber === step.stepNumber}
            isLast={index === playbook.steps.length - 1}
            compact={compact}
            disabled={anyRunning}
          />
        ))}
      </ol>
    </div>
  );
}
