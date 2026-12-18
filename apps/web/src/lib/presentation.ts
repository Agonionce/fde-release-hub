import {
  REQUIREMENT_STATUS_META,
  type CIStatus,
  type FeishuCardColor,
  type IMTriggerEventType,
  type MergeRequestState,
  type ReleaseStatus,
  type ReleaseType,
  type RequirementPriority,
  type RequirementStatus,
  type ReviewStatus,
  type WorkflowMode,
} from '@fde/shared';

/**
 * Presentation vocabulary shared by every view: labels plus static Tailwind class strings
 * (kept literal so the JIT compiler can see them). Domain truth stays in `@fde/shared`.
 */

export const STATUS_ORDER: RequirementStatus[] = (
  Object.keys(REQUIREMENT_STATUS_META) as RequirementStatus[]
).sort((a, b) => REQUIREMENT_STATUS_META[a].rank - REQUIREMENT_STATUS_META[b].rank);

export interface Tone {
  /** Solid fill (dots, gauge segments). */
  solid: string;
  /** Soft pill background + ink text. */
  pill: string;
  /** Ink text only. */
  text: string;
}

export const STATUS_TONE: Record<RequirementStatus, Tone> = {
  DEVELOPING: { solid: 'bg-st-dev', pill: 'bg-st-dev-soft text-st-dev-ink', text: 'text-st-dev-ink' },
  TESTING: { solid: 'bg-st-test', pill: 'bg-st-test-soft text-st-test-ink', text: 'text-st-test-ink' },
  PENDING_MERGE: { solid: 'bg-st-pend', pill: 'bg-st-pend-soft text-st-pend-ink', text: 'text-st-pend-ink' },
  MERGED: { solid: 'bg-st-merged', pill: 'bg-st-merged-soft text-st-merged-ink', text: 'text-st-merged-ink' },
  RELEASED: { solid: 'bg-st-rel', pill: 'bg-st-rel-soft text-st-rel-ink', text: 'text-st-rel-ink' },
};

export const WORKFLOW_MODE_META: Record<WorkflowMode, { label: string; short: string; hint: string }> = {
  TRUNK_BASED: {
    label: '主干发布',
    short: '主干',
    hint: 'main 主干集成，按 build-YYMMDD.N Tag 触发构建发布',
  },
  BRANCH_RELEASE: {
    label: '分支发布',
    short: '分支',
    hint: 'develop 集成 → release/x.y.z 发布 → 合入 main → 反合 develop',
  },
};

export const RELEASE_TYPE_META: Record<ReleaseType, { label: string; pill: string }> = {
  TRUNK_TAG: { label: '主干 Tag', pill: 'bg-brand-soft text-brand-ink' },
  RELEASE_BRANCH: { label: 'Release 分支', pill: 'bg-st-merged-soft text-st-merged-ink' },
  HOTFIX: { label: 'Hotfix', pill: 'bg-debt-soft text-debt-ink' },
};

export const RELEASE_STATUS_META: Record<ReleaseStatus, { label: string; pill: string; dot: string }> = {
  PUBLISHED: { label: '已发布', pill: 'bg-st-rel-soft text-st-rel-ink', dot: 'bg-st-rel' },
  IN_PROGRESS: { label: '发布中', pill: 'bg-st-test-soft text-st-test-ink', dot: 'bg-st-test' },
  ROLLED_BACK: { label: '已回滚', pill: 'bg-alert-soft text-alert-ink', dot: 'bg-alert' },
};

export const CI_META: Record<CIStatus, { label: string; pill: string }> = {
  PENDING: { label: 'CI 排队', pill: 'bg-st-dev-soft text-st-dev-ink' },
  RUNNING: { label: 'CI 运行中', pill: 'bg-st-test-soft text-st-test-ink' },
  SUCCESS: { label: 'CI 通过', pill: 'bg-st-rel-soft text-st-rel-ink' },
  FAILED: { label: 'CI 失败', pill: 'bg-alert-soft text-alert-ink' },
};

export const REVIEW_META: Record<ReviewStatus, { label: string; pill: string }> = {
  PENDING: { label: '待评审', pill: 'bg-st-dev-soft text-st-dev-ink' },
  APPROVED: { label: '评审通过', pill: 'bg-st-rel-soft text-st-rel-ink' },
  CHANGES_REQUESTED: { label: '要求修改', pill: 'bg-alert-soft text-alert-ink' },
};

export const MR_STATE_META: Record<MergeRequestState, { label: string; pill: string }> = {
  OPEN: { label: '进行中', pill: 'bg-brand-soft text-brand-ink' },
  MERGED: { label: '已合入', pill: 'bg-st-merged-soft text-st-merged-ink' },
  CLOSED: { label: '已关闭', pill: 'bg-st-dev-soft text-st-dev-ink' },
};

/** Priority stays in ink — carmine is reserved for rollback, orange for back-merge debt. */
export const PRIORITY_META: Record<RequirementPriority, { label: string; className: string }> = {
  // `text-surface` (not white): Obsidian ink is near-white, so a white label would vanish on it.
  P0: { label: 'P0', className: 'border-ink bg-ink text-surface' },
  P1: { label: 'P1', className: 'border-line-strong bg-surface text-ink-2' },
  P2: { label: 'P2', className: 'border-line bg-surface text-ink-3' },
};

export const TRIGGER_EVENT_LABEL: Record<IMTriggerEventType, string> = {
  REQUIREMENT_STATUS_CHANGED: '需求状态变更',
  RELEASE_PUBLISHED: '版本发布',
  RELEASE_ROLLED_BACK: '版本回滚',
  HOTFIX_PUBLISHED: 'Hotfix 发布',
  BACK_MERGE_REQUIRED: '待反合提醒',
  BACK_MERGE_COMPLETED: '反合完成',
};

export const TRIGGER_EVENT_HINT: Record<IMTriggerEventType, string> = {
  REQUIREMENT_STATUS_CHANGED: '需求整体状态（木桶最短板）发生流转时推送',
  RELEASE_PUBLISHED: '主干 Tag / Release 分支发布完成时推送发版报告',
  RELEASE_ROLLED_BACK: '线上版本回滚时推送红色告警卡片',
  HOTFIX_PUBLISHED: 'Hotfix 补丁版本上线时推送',
  BACK_MERGE_REQUIRED: '稳定分支有新提交需反合至开发主干时提醒',
  BACK_MERGE_COMPLETED: '反合 MR 合入、待反合标记清除时推送',
};

export const EVENT_TYPE_LABEL: Record<string, string> = {
  'branch.created': '创建分支',
  'commit.pushed': '推送提交',
  'mr.opened': '发起 MR',
  'mr.updated': '更新 MR',
  'mr.merged': '合入 MR',
  'tag.pushed': '推送 Tag',
  'release.published': '发布版本',
  'release.rolled_back': '版本回滚',
};

export interface FeishuTemplateTone {
  /** 3px colour bar above the header. */
  bar: string;
  /** Header band tint. */
  header: string;
  /** Header title ink. */
  title: string;
}

/**
 * Feishu interactive card header templates, one tone per theme: Daylight mirrors Feishu's light
 * card heads; Obsidian mirrors Feishu desktop dark mode (deep tinted band, luminous title).
 */
export const FEISHU_TEMPLATE: Record<FeishuCardColor, Record<'light' | 'dark', FeishuTemplateTone>> = {
  blue: {
    light: { bar: '#3370FF', header: '#EBF1FF', title: '#1D4FD7' },
    dark: { bar: '#4C8DFF', header: '#182747', title: '#96BEFF' },
  },
  wathet: {
    light: { bar: '#14A9E6', header: '#E6F6FD', title: '#0A6A94' },
    dark: { bar: '#33B1EB', header: '#132C3F', title: '#82D5FA' },
  },
  turquoise: {
    light: { bar: '#14B8A6', header: '#E3F8F5', title: '#0B7468' },
    dark: { bar: '#2DD4BF', header: '#0F2E2B', title: '#7EE8D8' },
  },
  green: {
    light: { bar: '#2EA44F', header: '#E6F6EA', title: '#17743A' },
    dark: { bar: '#3FB950', header: '#153020', title: '#85EA8E' },
  },
  yellow: {
    light: { bar: '#E8A600', header: '#FFF6DB', title: '#7A5300' },
    dark: { bar: '#F5B027', header: '#332610', title: '#FCD36D' },
  },
  orange: {
    light: { bar: '#F07B1D', header: '#FFF2E5', title: '#A84B00' },
    dark: { bar: '#F48C36', header: '#362213', title: '#FDBA74' },
  },
  red: {
    light: { bar: '#E0245E', header: '#FDECF1', title: '#B4153F' },
    dark: { bar: '#F24976', header: '#391725', title: '#FF9AB3' },
  },
  carmine: {
    light: { bar: '#C2185B', header: '#FBE9F0', title: '#9C1149' },
    dark: { bar: '#E04A86', header: '#36152A', title: '#F9A8C9' },
  },
  purple: {
    light: { bar: '#8B5CF6', header: '#F2ECFF', title: '#6234D4' },
    dark: { bar: '#A37CFA', header: '#281F45', title: '#D0B9FF' },
  },
  indigo: {
    light: { bar: '#4F5BD5', header: '#EDEEFC', title: '#363FA8' },
    dark: { bar: '#7C86F0', header: '#1E2246', title: '#B4BBFF' },
  },
  grey: {
    light: { bar: '#8A93A3', header: '#F0F2F5', title: '#4B5361' },
    dark: { bar: '#8E98A8', header: '#232836', title: '#C5CDD9' },
  },
};

export function feishuTemplate(color: FeishuCardColor, theme: 'light' | 'dark'): FeishuTemplateTone {
  return FEISHU_TEMPLATE[color][theme];
}

/** Deterministic business key tiles: solid `tile-*` fills (tokenised per theme) with white keys. */
export const BUSINESS_TILE_TINTS = [
  'bg-tile-1 text-white',
  'bg-tile-2 text-white',
  'bg-tile-3 text-white',
  'bg-tile-4 text-white',
  'bg-tile-5 text-white',
  'bg-tile-6 text-white',
] as const;
