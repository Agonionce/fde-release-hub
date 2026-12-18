import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import {
  GitLabRawWebhookSchema,
  GitWebhookEventSchema,
  type GitLabRawWebhook,
  type GitWebhookEvent,
  type RequirementSummary,
  type WebhookIngestResult,
} from '@fde/shared';
import { StatusPill, WorkflowModeBadge } from '../../components/domain/badges';
import { Button } from '../../components/ui/button';
import { Banner, EmptyState, ErrorState, Skeleton } from '../../components/ui/feedback';
import { Field, SegmentedControl, Select } from '../../components/ui/form';
import { apiClient } from '../../lib/api-client';
import { describeError } from '../../lib/api-error';
import { EVENT_TYPE_LABEL } from '../../lib/presentation';
import { useResource } from '../../lib/use-resource';
import { cn } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';
import {
  buildComposerDefaults,
  buildGitLabTemplate,
  COMPOSER_EVENT_TYPES,
  draftToEvent,
  GITLAB_TEMPLATE_LABEL,
  type ComposerDraft,
  type ComposerEventType,
  type GitLabTemplate,
} from './composer-presets';

type FieldSpec = {
  name: string;
  label: string;
  kind?: 'text' | 'textarea' | 'select';
  options?: Array<{ value: string; label: string }>;
  mono?: boolean;
  wide?: boolean;
  hint?: string;
};

const CI_OPTIONS = [
  { value: 'PENDING', label: 'PENDING 排队' },
  { value: 'RUNNING', label: 'RUNNING 运行中' },
  { value: 'SUCCESS', label: 'SUCCESS 通过' },
  { value: 'FAILED', label: 'FAILED 失败' },
];
const REVIEW_OPTIONS = [
  { value: 'PENDING', label: 'PENDING 待评审' },
  { value: 'APPROVED', label: 'APPROVED 通过' },
  { value: 'CHANGES_REQUESTED', label: 'CHANGES_REQUESTED 要求修改' },
];
const KEEP = { value: '', label: '保持不变' };

const FIELDS: Record<ComposerEventType, FieldSpec[]> = {
  'branch.created': [
    { name: 'branchName', label: '分支名', mono: true, wide: true, hint: '分支名中的需求编号会被自动识别' },
    { name: 'baseBranch', label: '基于分支', mono: true },
    { name: 'headSha', label: 'Head SHA', mono: true },
  ],
  'commit.pushed': [
    { name: 'branchName', label: '分支', mono: true, wide: true },
    { name: 'commitSha', label: 'Commit SHA', mono: true },
    { name: 'commitMessage', label: '提交信息', kind: 'textarea', wide: true },
  ],
  'mr.opened': [
    { name: 'externalMrId', label: 'MR 编号', mono: true },
    { name: 'isDraft', label: '草稿', kind: 'select', options: [{ value: 'false', label: '否' }, { value: 'true', label: '是（Draft）' }] },
    { name: 'title', label: 'MR 标题', wide: true },
    { name: 'sourceBranch', label: '源分支', mono: true },
    { name: 'targetBranch', label: '目标分支', mono: true },
    { name: 'ciStatus', label: 'CI 状态', kind: 'select', options: CI_OPTIONS },
    { name: 'reviewStatus', label: 'Review 状态', kind: 'select', options: REVIEW_OPTIONS },
    { name: 'labels', label: 'Labels', mono: true, wide: true, hint: '逗号分隔，如 approved, ready-to-merge' },
    { name: 'description', label: '描述', kind: 'textarea', wide: true },
  ],
  'mr.updated': [
    { name: 'externalMrId', label: 'MR 编号', mono: true },
    { name: 'isDraft', label: '草稿', kind: 'select', options: [KEEP, { value: 'false', label: '否' }, { value: 'true', label: '是' }] },
    { name: 'ciStatus', label: 'CI 状态', kind: 'select', options: [KEEP, ...CI_OPTIONS] },
    { name: 'reviewStatus', label: 'Review 状态', kind: 'select', options: [KEEP, ...REVIEW_OPTIONS] },
    { name: 'labels', label: 'Labels', mono: true, wide: true, hint: '留空表示不修改' },
    { name: 'title', label: '新标题', wide: true, hint: '留空表示不修改' },
  ],
  'mr.merged': [
    { name: 'externalMrId', label: 'MR 编号', mono: true },
    { name: 'mergeCommitSha', label: 'Merge SHA', mono: true },
    { name: 'sourceBranch', label: '源分支', mono: true, hint: 'main → develop 会被识别为反合' },
    { name: 'targetBranch', label: '目标分支', mono: true },
    { name: 'title', label: 'MR 标题', wide: true },
  ],
  'tag.pushed': [
    { name: 'tagName', label: 'Tag', mono: true, hint: '需匹配仓库 Tag 规则才会触发发布' },
    { name: 'targetBranch', label: '所在分支', mono: true },
    { name: 'commitSha', label: 'Commit SHA', mono: true },
    { name: 'message', label: 'Tag 说明', wide: true },
  ],
  'release.published': [
    { name: 'version', label: '版本号', mono: true },
    { name: 'tagName', label: 'Tag', mono: true },
    { name: 'branchName', label: '发布分支', mono: true, hint: 'release/* 为分支发布，hotfix/* 为 Hotfix' },
    { name: 'commitSha', label: 'Commit SHA', mono: true },
    { name: 'notes', label: '发布说明', kind: 'textarea', wide: true },
  ],
};

export function IngestResult({ result }: { result: WebhookIngestResult }) {
  return (
    <div className="space-y-2 rounded-lg border border-st-rel/30 bg-st-rel-soft/60 p-3 text-xs" aria-live="polite">
      <p className="font-medium text-st-rel-ink">已处理 {result.processedCount} 个事件</p>
      <p className="break-words text-ink-2">{result.summary}</p>
      {result.affectedRequirements.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {result.affectedRequirements.map((req: RequirementSummary) => (
            <span key={req.id} className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5">
              <span className="font-mono text-2xs text-ink-2">{req.key}</span>
              <StatusPill status={req.status} />
            </span>
          ))}
        </div>
      ) : null}
      <p className="text-2xs text-ink-3">
        {result.affectedRelease ? `版本 ${result.affectedRelease.repoName} ${result.affectedRelease.version}（${result.affectedRelease.status}） · ` : ''}
        飞书通知 {result.notificationsSent.length} 条
      </p>
    </div>
  );
}

function issuesOf(error: { issues: Array<{ path: (string | number)[]; message: string }> }): string[] {
  return error.issues.slice(0, 4).map((i) => `${i.path.join('.') || 'payload'}：${i.message}`);
}

export function WebhookComposer({ compact = false }: { compact?: boolean }) {
  const ws = useWorkspace();
  const business = ws.activeBusiness;
  const repos = business?.repositories ?? [];
  const [mode, setMode] = useState<'normalized' | 'gitlab'>('normalized');
  const [eventType, setEventType] = useState<ComposerEventType>('mr.opened');
  const [repoId, setRepoId] = useState('');
  /** null = automatic choice (derived synchronously from live data); '' = explicitly a brand-new key. */
  const [reqChoice, setReqChoice] = useState<string | null>(null);
  const [actor, setActor] = useState('developer');
  const [draft, setDraft] = useState<ComposerDraft>({});
  const [gitlabTemplate, setGitlabTemplate] = useState<GitLabTemplate>('mr_open');
  const [rawJson, setRawJson] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [result, setResult] = useState<WebhookIngestResult | null>(null);

  const requirements = useResource(
    business ? () => apiClient.listRequirements(business.id) : null,
    [ws.revision],
    business?.id ?? ''
  );
  const reqs = requirements.data ?? [];
  const repo = repos.find((r) => r.id === repoId) ?? repos[0];
  const autoKey = useMemo(() => {
    if (!repo || reqs.length === 0) return '';
    const candidate = reqs.find((r) => r.tracks.some((t) => t.repoId === repo.id) && r.status !== 'RELEASED') ?? reqs[0];
    return candidate?.key ?? '';
  }, [reqs, repo]);
  const reqKey = reqChoice ?? autoKey;
  const requirement = reqs.find((r) => r.key === reqKey);

  useEffect(() => {
    setRepoId('');
    setReqChoice(null);
    setResult(null);
    setSendError(null);
  }, [business?.id]);

  const regenerate = () => {
    if (!repo || !business) return;
    setDraft(buildComposerDefaults(eventType, repo, requirement, reqs, business.key));
    setRawJson(JSON.stringify(buildGitLabTemplate(gitlabTemplate, repo, requirement, reqs, business.key), null, 2));
  };

  // Re-prefill whenever the context that drives the defaults changes.
  useEffect(() => {
    regenerate();
    setResult(null);
    setSendError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventType, repo?.id, reqKey, gitlabTemplate, business?.id, requirements.data === undefined]);

  const normalized = useMemo(() => {
    if (!repo) return null;
    const candidate = draftToEvent(eventType, repo.id, actor, draft);
    const parsed = GitWebhookEventSchema.safeParse(candidate);
    return { candidate, parsed };
  }, [eventType, repo, actor, draft]);

  const gitlab = useMemo(() => {
    if (!rawJson.trim()) return { error: ['请输入 GitLab Webhook JSON'] as string[], payload: null as GitLabRawWebhook | null };
    try {
      const json: unknown = JSON.parse(rawJson);
      const parsed = GitLabRawWebhookSchema.safeParse(json);
      return parsed.success ? { error: null, payload: parsed.data } : { error: issuesOf(parsed.error), payload: null };
    } catch (error) {
      return { error: [`JSON 语法错误：${(error as Error).message}`], payload: null };
    }
  }, [rawJson]);

  if (!business) {
    return <EmptyState title="请先选择业务线" />;
  }
  if (repos.length === 0 || !repo) {
    return <EmptyState title="该业务尚未绑定仓库" description="通过「新建业务快捷接入」绑定仓库后即可推送事件。" />;
  }
  if (requirements.loading) {
    // Wait for live requirements so smart pre-fill never overwrites what the user starts typing.
    return (
      <div className="space-y-3" aria-label="正在加载 Webhook 编辑器">
        <Skeleton className="h-7 w-56" />
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (requirements.error && !requirements.data) {
    return <ErrorState error={requirements.error} onRetry={requirements.reload} title="需求数据加载失败，无法智能填充" />;
  }

  const invalid = mode === 'normalized' ? !normalized?.parsed.success : Boolean(gitlab.error);
  const validationList: string[] =
    mode === 'normalized'
      ? normalized && !normalized.parsed.success
        ? issuesOf(normalized.parsed.error)
        : []
      : gitlab.error ?? [];

  const send = async () => {
    setSending(true);
    setSendError(null);
    try {
      const res =
        mode === 'normalized'
          ? await apiClient.ingestNormalizedWebhook((normalized!.parsed as { data: GitWebhookEvent }).data)
          : await apiClient.ingestGitLabWebhook(repo.id, gitlab.payload!);
      setResult(res);
      ws.announce({
        title: mode === 'normalized' ? `Webhook 已处理 · ${eventType}` : 'GitLab Webhook 已处理',
        description: res.summary,
        affectedRequirements: res.affectedRequirements,
        notificationsSent: res.notificationsSent,
      });
    } catch (error) {
      setSendError(describeError(error));
    } finally {
      setSending(false);
    }
  };

  const fieldBox = (spec: FieldSpec): ReactNode => {
    const id = `composer-${compact ? 'c' : 'v'}-${spec.name}`;
    const value = draft[spec.name] ?? '';
    const onChange = (v: string) => setDraft((d) => ({ ...d, [spec.name]: v }));
    return (
      <Field key={spec.name} label={spec.label} htmlFor={id} hint={spec.hint} className={cn(spec.wide && 'sm:col-span-2', compact && 'sm:col-span-2')}>
        {spec.kind === 'select' ? (
          <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
            {spec.options!.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        ) : spec.kind === 'textarea' ? (
          <textarea id={id} className="field-input min-h-[56px] resize-y" value={value} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input id={id} className={cn('field-input', spec.mono && 'font-mono text-xs')} value={value} onChange={(e) => onChange(e.target.value)} />
        )}
      </Field>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Webhook 类型"
          size="sm"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setResult(null);
            setSendError(null);
          }}
          options={[
            { value: 'normalized', label: '标准事件' },
            { value: 'gitlab', label: 'GitLab 原始 JSON' },
          ]}
        />
        <Button size="xs" variant="ghost" icon={<Sparkles className="h-3 w-3" />} onClick={regenerate} className="ml-auto">
          智能填充
        </Button>
      </div>

      <div className={cn('grid gap-3', compact ? 'grid-cols-1' : 'sm:grid-cols-2 xl:grid-cols-4')}>
        <Field label="仓库" htmlFor={`composer-repo-${compact}`}>
          <Select id={`composer-repo-${compact}`} value={repo.id} onChange={(e) => setRepoId(e.target.value)}>
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}（{r.workflowMode === 'TRUNK_BASED' ? '主干' : '分支'}）
              </option>
            ))}
          </Select>
        </Field>
        <Field label="关联需求（用于填充）" htmlFor={`composer-req-${compact}`}>
          <Select id={`composer-req-${compact}`} value={reqKey} onChange={(e) => setReqChoice(e.target.value)}>
            <option value="">新需求编号（自动建档）</option>
            {reqs.map((r) => (
              <option key={r.id} value={r.key}>
                {r.key} · {r.title}
              </option>
            ))}
          </Select>
        </Field>
        {mode === 'normalized' ? (
          <Field label="事件类型" htmlFor={`composer-type-${compact}`}>
            <Select id={`composer-type-${compact}`} value={eventType} onChange={(e) => setEventType(e.target.value as ComposerEventType)}>
              {COMPOSER_EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t} · {EVENT_TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field label="GitLab 模板" htmlFor={`composer-tpl-${compact}`}>
            <Select id={`composer-tpl-${compact}`} value={gitlabTemplate} onChange={(e) => setGitlabTemplate(e.target.value as GitLabTemplate)}>
              {(Object.keys(GITLAB_TEMPLATE_LABEL) as GitLabTemplate[]).map((t) => (
                <option key={t} value={t}>
                  {GITLAB_TEMPLATE_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={mode === 'normalized' ? '操作人 actor' : '操作人（GitLab user_name）'} htmlFor={`composer-actor-${compact}`}>
          <input
            id={`composer-actor-${compact}`}
            className="field-input"
            value={actor}
            disabled={mode === 'gitlab'}
            title={mode === 'gitlab' ? 'GitLab 模式下使用 JSON 中的 user_name' : undefined}
            onChange={(e) => setActor(e.target.value)}
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-2xs text-ink-3">
        <WorkflowModeBadge mode={repo.workflowMode} compact />
        <span className="font-mono">
          主干 {repo.workflowConfig.trunkBranch} · 稳定 {repo.workflowConfig.stableBranch} · Tag /{repo.workflowConfig.tagPattern}/
        </span>
      </div>

      {mode === 'normalized' ? (
        <div className={cn('grid gap-3', compact ? 'grid-cols-1' : 'sm:grid-cols-2')}>
          {FIELDS[eventType].map(fieldBox)}
        </div>
      ) : (
        <Field label="GitLab Webhook Payload" htmlFor={`composer-raw-${compact}`} hint={`POST /api/webhooks/gitlab/${repo.id}`}>
          <textarea
            id={`composer-raw-${compact}`}
            spellCheck={false}
            className="field-input min-h-[220px] resize-y font-mono text-2xs leading-[18px]"
            value={rawJson}
            aria-invalid={Boolean(gitlab.error)}
            onChange={(e) => setRawJson(e.target.value)}
          />
        </Field>
      )}

      {validationList.length > 0 ? (
        <ul className="space-y-0.5 rounded-md border border-debt-line bg-debt-soft px-3 py-2 text-2xs text-debt-ink" aria-live="polite">
          {validationList.map((msg) => (
            <li key={msg}>{msg}</li>
          ))}
        </ul>
      ) : null}

      {mode === 'normalized' && !compact ? (
        <details className="group">
          <summary className="cursor-pointer select-none text-2xs font-medium text-ink-3 hover:text-ink">
            预览 POST /api/webhooks/git 请求体
          </summary>
          <pre className="code-block mt-2 max-h-64">{JSON.stringify(normalized?.parsed.success ? normalized.parsed.data : normalized?.candidate, null, 2)}</pre>
        </details>
      ) : null}

      {sendError ? (
        <Banner tone="alert" icon={<X className="h-4 w-4" />} title="Webhook 处理失败">
          {sendError}
        </Banner>
      ) : null}

      <div className="flex items-center gap-2">
        <Button variant="primary" size="sm" icon={<Send className="h-3.5 w-3.5" />} loading={sending} disabled={invalid} onClick={() => void send()}>
          发送 Webhook
        </Button>
        <span className="text-2xs text-ink-3">
          {mode === 'normalized' ? `${EVENT_TYPE_LABEL[eventType]} → ${repo.name}` : `GitLab ${gitlab.payload?.object_kind ?? ''} → ${repo.name}`}
        </span>
      </div>

      {result ? <IngestResult result={result} /> : null}
    </div>
  );
}
