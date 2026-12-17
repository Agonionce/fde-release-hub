import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Bell, Check, ChevronDown, GitBranch, GitMerge, Plus, Trash2, X, Zap } from 'lucide-react';
import {
  CreateBusinessRequestSchema,
  DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG,
  DEFAULT_TRUNK_WORKFLOW_CONFIG,
  IMTriggerEventTypeSchema,
  matchesReleaseTagPattern,
  type BusinessDetail,
  type GitPlatform,
  type IMTriggerEventType,
  type RepositoryWorkflowConfig,
  type WorkflowMode,
} from '@fde/shared';
import { Button, IconButton } from '../../components/ui/button';
import { Banner } from '../../components/ui/feedback';
import { Checkbox, Field, Select } from '../../components/ui/form';
import { Dialog } from '../../components/ui/overlay';
import { apiClient } from '../../lib/api-client';
import { describeError } from '../../lib/api-error';
import { TRIGGER_EVENT_HINT, TRIGGER_EVENT_LABEL, WORKFLOW_MODE_META } from '../../lib/presentation';
import { cn } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';

interface RepoDraft {
  uid: number;
  name: string;
  platform: GitPlatform;
  repoUrl: string;
  urlTouched: boolean;
  workflowMode: WorkflowMode;
}

const ALL_EVENTS = IMTriggerEventTypeSchema.options;
const PLATFORM_LABEL: Record<GitPlatform, string> = { GITLAB: 'GitLab', GITHUB: 'GitHub', GENERIC_GIT: 'Git' };

function presetConfig(mode: WorkflowMode): RepositoryWorkflowConfig {
  return { ...(mode === 'TRUNK_BASED' ? DEFAULT_TRUNK_WORKFLOW_CONFIG : DEFAULT_BRANCH_RELEASE_WORKFLOW_CONFIG) };
}

function suggestUrl(platform: GitPlatform, key: string, name: string): string {
  const repo = name.trim() || 'repo';
  const org = key.trim().toLowerCase() || 'org';
  if (platform === 'GITHUB') return `https://github.com/${org}/${repo}`;
  if (platform === 'GENERIC_GIT') return `git@git.internal:${org}/${repo}.git`;
  return `https://gitlab.internal/${org}/${repo}`;
}

const PRESETS: Array<{ mode: WorkflowMode; flow: string; fit: string }> = [
  {
    mode: 'TRUNK_BASED',
    flow: 'feat/* → main → Tag build-YYMMDD.N',
    fit: '高频迭代、单主干持续交付',
  },
  {
    mode: 'BRANCH_RELEASE',
    flow: 'feat/* → develop → release/x.y.z → main → 反合 develop',
    fit: '版本节奏明确、需要发布窗口与 Hotfix',
  },
];

let repoUid = 0;
function newRepo(mode: WorkflowMode): RepoDraft {
  repoUid += 1;
  return { uid: repoUid, name: '', platform: 'GITLAB', repoUrl: '', urlTouched: false, workflowMode: mode };
}

interface FormState {
  key: string;
  name: string;
  description: string;
  preset: WorkflowMode;
  config: RepositoryWorkflowConfig;
  repos: RepoDraft[];
  targetName: string;
  targetTouched: boolean;
  webhookUrl: string;
  events: IMTriggerEventType[];
}

function initialState(): FormState {
  return {
    key: '',
    name: '',
    description: '',
    preset: 'TRUNK_BASED',
    config: presetConfig('TRUNK_BASED'),
    repos: [newRepo('TRUNK_BASED')],
    targetName: '',
    targetTouched: false,
    webhookUrl: '',
    events: [...ALL_EVENTS],
  };
}

type Errors = Partial<Record<string, string>>;

function validate(form: FormState, existing: BusinessDetail[] | undefined): Errors {
  const errors: Errors = {};
  const keyResult = CreateBusinessRequestSchema.shape.key.safeParse(form.key);
  if (!form.key.trim()) errors.key = '请填写业务标识，例如 PAY';
  else if (!keyResult.success) errors.key = keyResult.error.issues[0]?.message ?? '业务标识格式不正确';
  else if (existing?.some((b) => b.key === keyResult.data)) errors.key = `业务标识 ${keyResult.data} 已存在`;
  if (!form.name.trim()) errors.name = '请填写业务名称';
  if (form.repos.length === 0) errors.repos = '至少绑定 1 个仓库';
  const seen = new Set<string>();
  form.repos.forEach((repo) => {
    const name = repo.name.trim();
    if (!name) errors[`repo-${repo.uid}-name`] = '请填写仓库名';
    else if (!/^[A-Za-z0-9._/-]+$/.test(name)) errors[`repo-${repo.uid}-name`] = '仅支持字母、数字、. _ - /';
    else if (seen.has(name)) errors[`repo-${repo.uid}-name`] = '仓库名重复';
    seen.add(name);
  });
  try {
    new RegExp(form.config.tagPattern);
  } catch {
    errors.tagPattern = '不是合法的正则表达式';
  }
  (['trunkBranch', 'stableBranch', 'releaseBranchPrefix', 'hotfixBranchPrefix'] as const).forEach((k) => {
    if (!form.config[k].trim()) errors[k] = '不能为空';
  });
  if (form.webhookUrl.trim() && !/^https:\/\/\S+$/.test(form.webhookUrl.trim())) {
    errors.webhookUrl = 'Webhook 地址需以 https:// 开头';
  }
  if (!(form.targetName.trim() || form.name.trim())) errors.targetName = '请填写通知群名称';
  return errors;
}

export function OnboardingDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ws = useWorkspace();
  const [form, setForm] = useState<FormState>(initialState);
  const [attempted, setAttempted] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [sampleTag, setSampleTag] = useState('');
  const [phase, setPhase] = useState<'idle' | 'creating' | 'binding'>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [created, setCreated] = useState<BusinessDetail | null>(null);
  const [failedRepoUids, setFailedRepoUids] = useState<Map<number, string>>(new Map());
  const keyRef = useRef<HTMLInputElement>(null);

  const errors = useMemo(() => validate(form, created ? undefined : ws.businesses), [form, created, ws.businesses]);
  const showError = (field: string) => (attempted ? errors[field] ?? null : null);
  const busy = phase !== 'idle';
  const targetName = form.targetTouched ? form.targetName : form.name.trim() ? `${form.name.trim()}研发发布群` : '';

  const update = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const updateRepo = (uid: number, patch: Partial<RepoDraft>) =>
    setForm((f) => ({
      ...f,
      repos: f.repos.map((r) => {
        if (r.uid !== uid) return r;
        const next = { ...r, ...patch };
        if (!next.urlTouched) next.repoUrl = suggestUrl(next.platform, f.key, next.name);
        return next;
      }),
    }));

  const reset = () => {
    setForm(initialState());
    setAttempted(false);
    setAdvancedOpen(false);
    setSampleTag('');
    setPhase('idle');
    setSubmitError(null);
    setCreated(null);
    setFailedRepoUids(new Map());
  };

  const close = () => {
    if (busy) return;
    if (created) {
      ws.refresh();
      ws.selectBusiness(created.id);
    }
    reset();
    onClose();
  };

  const choosePreset = (mode: WorkflowMode) => {
    setForm((f) => ({
      ...f,
      preset: mode,
      config: presetConfig(mode),
      repos: f.repos.map((r) => ({ ...r, workflowMode: mode })),
    }));
  };

  const bindRepositories = async (business: BusinessDetail, repos: RepoDraft[]) => {
    setPhase('binding');
    setProgress({ done: 0, total: repos.length });
    const failures = new Map<number, string>();
    for (const [index, repo] of repos.entries()) {
      try {
        await apiClient.addRepository(business.id, {
          name: repo.name.trim(),
          platform: repo.platform,
          repoUrl: (repo.repoUrl || suggestUrl(repo.platform, form.key, repo.name)).trim(),
          workflowMode: repo.workflowMode,
          workflowConfig: repo.workflowMode === form.preset ? form.config : presetConfig(repo.workflowMode),
        });
      } catch (error) {
        failures.set(repo.uid, describeError(error));
      }
      setProgress({ done: index + 1, total: repos.length });
    }
    return failures;
  };

  const finish = (business: BusinessDetail, repoCount: number) => {
    ws.announce({
      title: `已接入业务 ${business.key} · ${business.name}`,
      description: `绑定 ${repoCount} 个仓库，飞书通知将投递到「${business.imConfig.targetName}」`,
    });
    ws.selectBusiness(business.id);
    ws.setView('requirements');
    reset();
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    setSubmitError(null);
    if (Object.keys(errors).length > 0) {
      if (errors.key) keyRef.current?.focus();
      return;
    }
    let business = created;
    try {
      if (!business) {
        setPhase('creating');
        business = await apiClient.createBusiness({
          key: form.key.trim().toUpperCase(),
          name: form.name.trim(),
          description: form.description.trim(),
          imConfig: {
            provider: 'FEISHU',
            targetName: targetName.trim(),
            webhookUrl: form.webhookUrl.trim() || undefined,
            enabledEvents: form.events,
          },
          repositories: [],
        });
        setCreated(business);
      }
      const pending = failedRepoUids.size > 0 ? form.repos.filter((r) => failedRepoUids.has(r.uid)) : form.repos;
      const failures = await bindRepositories(business, pending);
      setFailedRepoUids(failures);
      setPhase('idle');
      if (failures.size > 0) {
        setSubmitError(`业务已创建，但有 ${failures.size} 个仓库绑定失败，可修改后重试。`);
        ws.refresh();
        return;
      }
      finish(business, form.repos.length);
    } catch (error) {
      setPhase('idle');
      setSubmitError(describeError(error));
    }
  };

  const sampleResult = sampleTag.trim() ? matchesReleaseTagPattern(sampleTag.trim(), form.config) : null;

  return (
    <Dialog
      open={open}
      onClose={close}
      dismissible={!busy}
      size="lg"
      icon={<Zap className="h-4 w-4" />}
      title="新建业务快捷接入"
      description="一次完成：业务标识、工作流预设与分支规则、仓库绑定、飞书群通知。"
      initialFocusRef={keyRef}
      footer={
        <>
          <span className="mr-auto text-xs text-ink-3" aria-live="polite">
            {phase === 'creating' ? '正在创建业务…' : phase === 'binding' ? `正在绑定仓库 ${progress.done}/${progress.total}…` : created ? `业务 ${created.key} 已创建` : null}
          </span>
          <Button variant="ghost" onClick={close} disabled={busy}>
            {created ? '稍后处理' : '取消'}
          </Button>
          <Button variant="primary" type="submit" form="onboarding-form" loading={busy} icon={<Check className="h-3.5 w-3.5" />}>
            {created ? '重试失败仓库' : '创建并接入'}
          </Button>
        </>
      }
    >
      <form id="onboarding-form" onSubmit={submit} noValidate className="space-y-6">
        {submitError ? (
          <Banner tone="alert" icon={<X className="h-4 w-4" />} title="接入未完成">
            {submitError}
          </Banner>
        ) : null}

        <section aria-labelledby="ob-basic" className="space-y-3">
          <h3 id="ob-basic" className="text-sm font-semibold text-ink">
            业务信息
          </h3>
          <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <Field label="业务标识" required htmlFor="ob-key" error={showError('key')} hint="需求编号前缀">
              <input
                id="ob-key"
                ref={keyRef}
                className="field-input font-mono uppercase"
                placeholder="OPS"
                maxLength={10}
                value={form.key}
                disabled={busy || Boolean(created)}
                aria-invalid={Boolean(showError('key'))}
                onChange={(e) => {
                  const key = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                  setForm((f) => ({
                    ...f,
                    key,
                    repos: f.repos.map((r) => (r.urlTouched ? r : { ...r, repoUrl: suggestUrl(r.platform, key, r.name) })),
                  }));
                }}
              />
            </Field>
            <Field label="业务名称" required htmlFor="ob-name" error={showError('name')}>
              <input
                id="ob-name"
                className="field-input"
                placeholder="例如：运维效能平台"
                maxLength={80}
                value={form.name}
                disabled={busy || Boolean(created)}
                aria-invalid={Boolean(showError('name'))}
                onChange={(e) => update({ name: e.target.value })}
              />
            </Field>
          </div>
          <Field label="业务描述" htmlFor="ob-desc">
            <textarea
              id="ob-desc"
              className="field-input min-h-[56px] resize-y"
              placeholder="一句话说明业务范围与交付节奏（可选）"
              maxLength={500}
              value={form.description}
              disabled={busy || Boolean(created)}
              onChange={(e) => update({ description: e.target.value })}
            />
          </Field>
        </section>

        <section aria-labelledby="ob-workflow" className="space-y-3">
          <h3 id="ob-workflow" className="text-sm font-semibold text-ink">
            工作流预设
          </h3>
          <div role="radiogroup" aria-labelledby="ob-workflow" className="grid gap-2 sm:grid-cols-2">
            {PRESETS.map((preset) => {
              const selected = form.preset === preset.mode;
              const Icon = preset.mode === 'TRUNK_BASED' ? GitMerge : GitBranch;
              return (
                <button
                  key={preset.mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={busy || Boolean(created)}
                  onClick={() => choosePreset(preset.mode)}
                  className={cn(
                    'rounded-lg border p-3 text-left transition-colors duration-150 disabled:cursor-not-allowed',
                    selected ? 'border-brand bg-brand-soft/60 ring-1 ring-brand' : 'border-line hover:border-line-strong'
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon className={cn('h-4 w-4', selected ? 'text-brand' : 'text-ink-3')} aria-hidden />
                    <span className="text-sm font-semibold text-ink">{WORKFLOW_MODE_META[preset.mode].label}</span>
                    {selected ? <Check className="ml-auto h-4 w-4 text-brand" aria-hidden /> : null}
                  </span>
                  <span className="mt-1.5 block font-mono text-2xs text-ink-2">{preset.flow}</span>
                  <span className="mt-1 block text-xs text-ink-3">{preset.fit}</span>
                </button>
              );
            })}
          </div>
          <div className="rounded-lg border border-line">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-ink-2 hover:bg-canvas"
            >
              <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-150', advancedOpen ? 'rotate-0' : '-rotate-90')} aria-hidden />
              <span className="font-medium">分支与 Tag 规则</span>
              <span className="truncate font-mono text-ink-3">
                {form.config.trunkBranch} / {form.config.stableBranch} / {form.config.releaseBranchPrefix}* / {form.config.hotfixBranchPrefix}*
              </span>
            </button>
            {advancedOpen ? (
              <div className="grid gap-3 border-t border-line p-3 sm:grid-cols-2">
                {(
                  [
                    ['trunkBranch', '开发主干分支'],
                    ['stableBranch', '稳定发布分支'],
                    ['releaseBranchPrefix', 'Release 分支前缀'],
                    ['hotfixBranchPrefix', 'Hotfix 分支前缀'],
                  ] as const
                ).map(([k, label]) => (
                  <Field key={k} label={label} htmlFor={`ob-${k}`} error={showError(k)}>
                    <input
                      id={`ob-${k}`}
                      className="field-input font-mono"
                      value={form.config[k]}
                      disabled={busy || Boolean(created)}
                      aria-invalid={Boolean(showError(k))}
                      onChange={(e) => update({ config: { ...form.config, [k]: e.target.value } })}
                    />
                  </Field>
                ))}
                <Field label="发布 Tag 正则" htmlFor="ob-tag" error={showError('tagPattern')} className="sm:col-span-2">
                  <input
                    id="ob-tag"
                    className="field-input font-mono"
                    value={form.config.tagPattern}
                    disabled={busy || Boolean(created)}
                    aria-invalid={Boolean(showError('tagPattern'))}
                    onChange={(e) => update({ config: { ...form.config, tagPattern: e.target.value } })}
                  />
                </Field>
                <Field label="试一试 Tag 是否命中规则" htmlFor="ob-sample" className="sm:col-span-2">
                  <div className="flex items-center gap-2">
                    <input
                      id="ob-sample"
                      className="field-input font-mono"
                      placeholder={form.preset === 'TRUNK_BASED' ? 'build-261217.1' : 'v1.2.0'}
                      value={sampleTag}
                      onChange={(e) => setSampleTag(e.target.value)}
                    />
                    {sampleResult !== null ? (
                      <span className={cn('shrink-0 text-xs font-medium', sampleResult ? 'text-st-rel-ink' : 'text-alert-ink')}>
                        {sampleResult ? '命中，将触发发布' : '未命中，将被忽略'}
                      </span>
                    ) : null}
                  </div>
                </Field>
              </div>
            ) : null}
          </div>
        </section>

        <section aria-labelledby="ob-repos" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 id="ob-repos" className="text-sm font-semibold text-ink">
              绑定仓库 <span className="font-normal text-ink-3">（1..N 个，按仓库独立选择工作流）</span>
            </h3>
            <Button
              size="xs"
              variant="ghost"
              icon={<Plus className="h-3.5 w-3.5" />}
              disabled={busy || Boolean(created)}
              onClick={() => update({ repos: [...form.repos, newRepo(form.preset)] })}
            >
              添加仓库
            </Button>
          </div>
          {showError('repos') ? <p className="text-xs text-alert-ink">{showError('repos')}</p> : null}
          <ul className="space-y-2">
            {form.repos.map((repo, index) => {
              const failure = failedRepoUids.get(repo.uid);
              const locked = busy || (Boolean(created) && !failure);
              return (
                <li
                  key={repo.uid}
                  className={cn('rounded-lg border p-2.5', failure ? 'border-alert-line bg-alert-soft/40' : 'border-line bg-canvas/60')}
                >
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_104px_128px_auto]">
                    <Field label={`仓库 ${index + 1}`} htmlFor={`ob-repo-${repo.uid}`} error={showError(`repo-${repo.uid}-name`) ?? failure ?? null}>
                      <input
                        id={`ob-repo-${repo.uid}`}
                        className="field-input font-mono"
                        placeholder="ops-api"
                        value={repo.name}
                        disabled={locked}
                        aria-invalid={Boolean(showError(`repo-${repo.uid}-name`) || failure)}
                        onChange={(e) => updateRepo(repo.uid, { name: e.target.value })}
                      />
                    </Field>
                    <Field label="平台" htmlFor={`ob-platform-${repo.uid}`}>
                      <Select
                        id={`ob-platform-${repo.uid}`}
                        value={repo.platform}
                        disabled={locked}
                        onChange={(e) => updateRepo(repo.uid, { platform: e.target.value as GitPlatform })}
                      >
                        {(Object.keys(PLATFORM_LABEL) as GitPlatform[]).map((p) => (
                          <option key={p} value={p}>
                            {PLATFORM_LABEL[p]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="工作流" htmlFor={`ob-mode-${repo.uid}`}>
                      <Select
                        id={`ob-mode-${repo.uid}`}
                        value={repo.workflowMode}
                        disabled={locked}
                        onChange={(e) => updateRepo(repo.uid, { workflowMode: e.target.value as WorkflowMode })}
                      >
                        <option value="TRUNK_BASED">主干发布</option>
                        <option value="BRANCH_RELEASE">分支发布</option>
                      </Select>
                    </Field>
                    <div className="flex items-end">
                      <IconButton
                        label={`移除仓库 ${repo.name || index + 1}`}
                        disabled={locked || form.repos.length <= 1}
                        onClick={() => update({ repos: form.repos.filter((r) => r.uid !== repo.uid) })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </IconButton>
                    </div>
                  </div>
                  <input
                    aria-label={`仓库 ${index + 1} 地址`}
                    className="field-input mt-2 font-mono text-xs"
                    placeholder="https://gitlab.internal/org/repo"
                    value={repo.repoUrl}
                    disabled={locked}
                    onChange={(e) => updateRepo(repo.uid, { repoUrl: e.target.value, urlTouched: true })}
                  />
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="ob-im" className="space-y-3">
          <h3 id="ob-im" className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Bell className="h-4 w-4 text-ink-3" aria-hidden />
            飞书群通知
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="通知群名称" required htmlFor="ob-target" error={showError('targetName')}>
              <input
                id="ob-target"
                className="field-input"
                placeholder="研发发布协同群"
                value={targetName}
                disabled={busy || Boolean(created)}
                onChange={(e) => update({ targetName: e.target.value, targetTouched: true })}
              />
            </Field>
            <Field label="机器人 Webhook" htmlFor="ob-webhook" error={showError('webhookUrl')} hint="可选；未填写时以 Dry-Run 方式记录卡片">
              <input
                id="ob-webhook"
                className="field-input font-mono text-xs"
                placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/…"
                value={form.webhookUrl}
                disabled={busy || Boolean(created)}
                aria-invalid={Boolean(showError('webhookUrl'))}
                onChange={(e) => update({ webhookUrl: e.target.value })}
              />
            </Field>
          </div>
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-ink-2">
              推送触发事件 <span className="font-normal text-ink-3">已选 {form.events.length}/{ALL_EVENTS.length}</span>
            </legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {ALL_EVENTS.map((evt) => (
                <Checkbox
                  key={evt}
                  checked={form.events.includes(evt)}
                  disabled={busy || Boolean(created)}
                  onChange={(checked) =>
                    update({ events: checked ? [...form.events, evt] : form.events.filter((e) => e !== evt) })
                  }
                >
                  <span className="block font-medium text-ink">{TRIGGER_EVENT_LABEL[evt]}</span>
                  <span className="block text-xs text-ink-3">{TRIGGER_EVENT_HINT[evt]}</span>
                </Checkbox>
              ))}
            </div>
          </fieldset>
        </section>
      </form>
    </Dialog>
  );
}
