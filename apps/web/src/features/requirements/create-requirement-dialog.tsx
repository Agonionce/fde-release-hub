import { useMemo, useRef, useState, type FormEvent } from 'react';
import { FilePlus2, X } from 'lucide-react';
import { CreateRequirementRequestSchema, type BusinessDetail, type RequirementPriority } from '@fde/shared';
import { WorkflowModeBadge } from '../../components/domain/badges';
import { Button } from '../../components/ui/button';
import { Banner } from '../../components/ui/feedback';
import { Checkbox, Field, SegmentedControl } from '../../components/ui/form';
import { Dialog } from '../../components/ui/overlay';
import { apiClient } from '../../lib/api-client';
import { describeError } from '../../lib/api-error';
import { useWorkspace } from '../../state/workspace';

interface Draft {
  key: string;
  title: string;
  description: string;
  owner: string;
  priority: RequirementPriority;
  repoIds: string[];
}

const EMPTY: Draft = { key: '', title: '', description: '', owner: '', priority: 'P1', repoIds: [] };

export function CreateRequirementDialog({
  open,
  onClose,
  business,
}: {
  open: boolean;
  onClose: () => void;
  business: BusinessDetail;
}) {
  const ws = useWorkspace();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const errors = useMemo(() => {
    const out: Partial<Record<'key' | 'title' | 'owner' | 'repos', string>> = {};
    const key = draft.key.trim().toUpperCase();
    if (key) {
      if (!CreateRequirementRequestSchema.shape.key.safeParse(key).success) out.key = `格式应为 ${business.key}-123`;
      else if (!key.startsWith(`${business.key}-`)) out.key = `需以 ${business.key}- 开头`;
    }
    if (!draft.title.trim()) out.title = '请填写需求标题';
    else if (draft.title.trim().length > 160) out.title = '标题不超过 160 字';
    if (draft.owner.trim().length > 60) out.owner = '负责人不超过 60 字';
    if (business.repositories.length > 0 && draft.repoIds.length === 0) out.repos = '至少选择 1 个预期涉及的仓库';
    return out;
  }, [draft, business]);

  const close = () => {
    if (submitting) return;
    setDraft(EMPTY);
    setAttempted(false);
    setSubmitError(null);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    setSubmitError(null);
    if (Object.keys(errors).length > 0) {
      if (errors.title) titleRef.current?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiClient.createRequirement(business.id, {
        key: draft.key.trim() ? draft.key.trim().toUpperCase() : undefined,
        title: draft.title.trim(),
        description: draft.description.trim(),
        owner: draft.owner.trim() || 'Product Manager',
        priority: draft.priority,
        expectedRepoIds: draft.repoIds,
      });
      ws.announce({
        title: `已创建需求 ${created.key}`,
        description: `${created.title} · 关联 ${created.tracks.length} 个仓库，等待 Git 事件驱动状态流转`,
        affectedRequirements: [created],
      });
      setSubmitting(false);
      close();
    } catch (error) {
      setSubmitting(false);
      setSubmitError(describeError(error));
    }
  };

  const err = (k: keyof typeof errors) => (attempted ? errors[k] ?? null : null);

  return (
    <Dialog
      open={open}
      onClose={close}
      dismissible={!submitting}
      icon={<FilePlus2 className="h-4 w-4" />}
      title="新建需求"
      description={`${business.name} · 状态将由关联仓库的 Git 事件自动推导`}
      initialFocusRef={titleRef}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={submitting}>
            取消
          </Button>
          <Button variant="primary" type="submit" form="create-requirement-form" loading={submitting}>
            创建需求
          </Button>
        </>
      }
    >
      <form id="create-requirement-form" noValidate onSubmit={submit} className="space-y-4">
        {submitError ? (
          <Banner tone="alert" icon={<X className="h-4 w-4" />} title="创建失败">
            {submitError}
          </Banner>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
          <Field label="需求标题" required htmlFor="req-title" error={err('title')}>
            <input
              id="req-title"
              ref={titleRef}
              className="field-input"
              placeholder="例如：商户后台支持批量退款"
              value={draft.title}
              aria-invalid={Boolean(err('title'))}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </Field>
          <Field label="需求编号" htmlFor="req-key" error={err('key')} hint="留空自动生成">
            <input
              id="req-key"
              className="field-input font-mono uppercase"
              placeholder={`${business.key}-1xx`}
              value={draft.key}
              aria-invalid={Boolean(err('key'))}
              onChange={(e) => setDraft({ ...draft, key: e.target.value.toUpperCase() })}
            />
          </Field>
        </div>
        <Field label="描述" htmlFor="req-desc">
          <textarea
            id="req-desc"
            className="field-input min-h-[72px] resize-y"
            placeholder="背景、验收标准等（可选）"
            maxLength={2000}
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="负责人" htmlFor="req-owner" error={err('owner')}>
            <input
              id="req-owner"
              className="field-input"
              placeholder="Product Manager"
              value={draft.owner}
              aria-invalid={Boolean(err('owner'))}
              onChange={(e) => setDraft({ ...draft, owner: e.target.value })}
            />
          </Field>
          <Field label="优先级">
            <SegmentedControl
              label="优先级"
              value={draft.priority}
              onChange={(priority) => setDraft({ ...draft, priority })}
              options={[
                { value: 'P0', label: 'P0 紧急' },
                { value: 'P1', label: 'P1 高' },
                { value: 'P2', label: 'P2 常规' },
              ]}
            />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-xs font-medium text-ink-2">
            预期涉及的仓库 <span className="font-normal text-ink-3">多选即开启跨仓木桶聚合</span>
          </legend>
          {business.repositories.length === 0 ? (
            <p className="text-xs text-ink-3">该业务尚未绑定仓库，需求将在首个 Git 事件到达时自动关联。</p>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {business.repositories.map((repo) => (
                <Checkbox
                  key={repo.id}
                  checked={draft.repoIds.includes(repo.id)}
                  onChange={(checked) =>
                    setDraft({
                      ...draft,
                      repoIds: checked ? [...draft.repoIds, repo.id] : draft.repoIds.filter((id) => id !== repo.id),
                    })
                  }
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs text-ink">{repo.name}</span>
                    <WorkflowModeBadge mode={repo.workflowMode} compact />
                  </span>
                </Checkbox>
              ))}
            </div>
          )}
          {err('repos') ? <p className="mt-1 text-xs text-alert-ink">{err('repos')}</p> : null}
        </fieldset>
      </form>
    </Dialog>
  );
}
