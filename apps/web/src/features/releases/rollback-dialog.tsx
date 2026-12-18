import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, RotateCcw, X } from 'lucide-react';
import type { ReleaseSummary } from '@fde/shared';
import { ReleaseTypeBadge, StatusPill } from '../../components/domain/badges';
import { Button } from '../../components/ui/button';
import { Banner, Skeleton } from '../../components/ui/feedback';
import { Field, Select } from '../../components/ui/form';
import { Dialog } from '../../components/ui/overlay';
import { apiClient } from '../../lib/api-client';
import { describeError } from '../../lib/api-error';
import { useResource } from '../../lib/use-resource';
import { formatDateTime } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';

const REASON_PRESETS = ['线上故障：核心链路报错率上升', '性能回退：接口 P99 超出阈值', '数据异常：对账金额不一致'];

export function RollbackDialog({ release, onClose }: { release: ReleaseSummary | null; onClose: () => void }) {
  const ws = useWorkspace();
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [operator, setOperator] = useState('Release Manager');
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setTargetId('');
    setReason('');
    setAttempted(false);
    setSubmitError(null);
  }, [release?.id]);

  const peers = useResource(
    release ? () => apiClient.listReleases(release.businessId, { repoId: release.repoId, status: 'PUBLISHED' }) : null,
    [],
    release?.id ?? ''
  );

  const candidates = useMemo(() => (peers.data ?? []).filter((r) => r.id !== release?.id), [peers.data, release?.id]);
  const autoTarget = useMemo(() => {
    if (!release) return undefined;
    const at = release.publishedAt ?? release.createdAt;
    return candidates
      .filter((r) => (r.publishedAt ?? r.createdAt) < at)
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))[0];
  }, [candidates, release]);
  const target = targetId ? candidates.find((r) => r.id === targetId) : autoTarget;

  const reasonError = attempted && !reason.trim() ? '请填写回滚原因，将同步到飞书告警卡片与需求回滚记录' : null;
  const operatorError = attempted && !operator.trim() ? '请填写操作人' : null;
  const business = ws.businesses?.find((b) => b.id === release?.businessId);
  const notifies = business?.imConfig.enabledEvents.includes('RELEASE_ROLLED_BACK');

  const close = () => {
    if (!submitting) onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!release) return;
    setAttempted(true);
    setSubmitError(null);
    if (!reason.trim() || !operator.trim()) {
      reasonRef.current?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiClient.rollbackRelease(release.id, {
        reason: reason.trim(),
        operator: operator.trim(),
        targetReleaseId: targetId || undefined,
      });
      ws.announce({
        title: `已回滚 ${release.repoName} ${release.version}`,
        description: `线上版本回退至 ${result.activeTargetVersion ?? '—'}，${result.affectedRequirements.length} 个需求进入「回滚待重发」`,
        affectedRequirements: result.affectedRequirements,
        notificationsSent: result.notificationsSent,
      });
      setSubmitting(false);
      onClose();
    } catch (error) {
      setSubmitting(false);
      setSubmitError(describeError(error));
    }
  };

  return (
    <Dialog
      open={Boolean(release)}
      onClose={close}
      dismissible={!submitting}
      tone="danger"
      icon={<RotateCcw className="h-4 w-4" />}
      title="紧急版本回滚"
      description="回滚后，该版本交付的需求在本仓的轨迹将从「已发布」退回「已合入」并标记回滚告警，代码保留在 Git 中等待 Hotfix 或重新发版。"
      initialFocusRef={reasonRef}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button variant="danger" type="submit" form="rollback-form" loading={submitting} icon={<RotateCcw className="h-3.5 w-3.5" />}>
            确认回滚 {release?.version}
          </Button>
        </>
      }
    >
      {release ? (
        <form id="rollback-form" noValidate onSubmit={submit} className="space-y-4">
          {submitError ? (
            <Banner tone="alert" icon={<X className="h-4 w-4" />} title="回滚失败">
              {submitError}
            </Banner>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-alert-line bg-alert-soft/60 px-3 py-2.5 text-sm">
            <span className="font-mono text-ink-2">{release.repoName}</span>
            <span className="font-mono font-semibold text-alert-ink line-through decoration-alert/50">{release.version}</span>
            <ReleaseTypeBadge type={release.releaseType} />
            <ArrowRight className="h-3.5 w-3.5 text-ink-3" aria-hidden />
            {peers.loading ? (
              <Skeleton className="h-3 w-16" />
            ) : (
              <span className="font-mono font-semibold text-ink">{target?.version ?? '无更早已发布版本'}</span>
            )}
            <span className="ml-auto text-2xs text-ink-3">发布于 {formatDateTime(release.publishedAt)}</span>
          </div>

          <Field label="回滚至" htmlFor="rb-target" hint="默认回退到同仓库上一个已发布版本">
            <Select id="rb-target" value={targetId} disabled={submitting || peers.loading} onChange={(e) => setTargetId(e.target.value)}>
              <option value="">自动：上一个已发布版本{autoTarget ? `（${autoTarget.version}）` : '（无）'}</option>
              {candidates.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.version} · {formatDateTime(r.publishedAt)}
                </option>
              ))}
            </Select>
          </Field>

          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-2">
              受影响需求 <span className="font-normal text-ink-3">{release.requirements.length} 个</span>
            </p>
            {release.requirements.length === 0 ? (
              <p className="text-xs text-ink-3">该版本未交付需求，回滚只影响线上版本记录。</p>
            ) : (
              <ul className="max-h-40 divide-y divide-line overflow-y-auto rounded-lg border border-line">
                {release.requirements.map((item) => (
                  <li key={item.requirementId} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                    <span className="font-mono text-2xs text-ink-3">{item.key}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{item.title}</span>
                    <StatusPill status="RELEASED" />
                    <ArrowRight className="h-3 w-3 shrink-0 text-ink-4" aria-hidden />
                    <StatusPill status="MERGED" />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Field label="回滚原因" required htmlFor="rb-reason" error={reasonError}>
            <textarea
              id="rb-reason"
              ref={reasonRef}
              className="field-input min-h-[72px] resize-y"
              maxLength={500}
              placeholder="描述线上现象与影响范围"
              value={reason}
              disabled={submitting}
              aria-invalid={Boolean(reasonError)}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {REASON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={submitting}
                onClick={() => setReason(preset)}
                className="rounded-full border border-line bg-surface px-2 py-0.5 text-2xs text-ink-2 transition-colors duration-150 hover:border-alert-line hover:text-alert-ink"
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="操作人" required htmlFor="rb-operator" error={operatorError}>
              <input
                id="rb-operator"
                className="field-input"
                value={operator}
                maxLength={60}
                disabled={submitting}
                aria-invalid={Boolean(operatorError)}
                onChange={(e) => setOperator(e.target.value)}
              />
            </Field>
            <div className="self-end pb-1 text-xs text-ink-3">
              {notifies
                ? `将向飞书「${business?.imConfig.targetName}」推送红色回滚告警卡片`
                : '该业务未开启「版本回滚」飞书通知'}
            </div>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}
