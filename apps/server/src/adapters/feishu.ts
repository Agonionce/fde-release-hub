import {
  REQUIREMENT_STATUS_META,
  type BusinessSummary,
  type FeishuInteractiveCard,
  type IIMNotificationSender,
  type IMMessagePayload,
  type IMNotificationRecord,
  type MergeRequestRecord,
  type ReleaseSummary,
  type Repository,
  type RequirementStatus,
  type RequirementSummary,
} from '@fde/shared';
import type { DB } from '../db/connection';
import { notifications } from '../db/schema';
import { createId, nowIso } from '../lib/http';

type Business = Pick<BusinessSummary, 'id' | 'name' | 'imConfig'>;

type ReleaseNotice = {
  triggerEvent: 'RELEASE_PUBLISHED' | 'RELEASE_ROLLED_BACK' | 'HOTFIX_PUBLISHED' | 'BACK_MERGE_REQUIRED';
  release: ReleaseSummary;
};

export type Notice = { actor: string } & (
  | {
      triggerEvent: 'REQUIREMENT_STATUS_CHANGED';
      requirement: RequirementSummary;
      before: RequirementStatus;
    }
  | ReleaseNotice
  | { triggerEvent: 'BACK_MERGE_COMPLETED'; mr: MergeRequestRecord }
);

/** Render Feishu cards and audit deliveries in the caller's database transaction. */
export class FeishuAuditDryRunSender implements IIMNotificationSender {
  readonly provider = 'FEISHU';

  constructor(private readonly db: DB) {}

  private static releaseCard(
    repo: Repository,
    event: ReleaseNotice,
  ): Omit<FeishuInteractiveCard, 'footerNote' | 'subtitle'> {
    const { stableBranch, trunkBranch } = repo.workflowConfig;
    const { version, requirements, notes, rollbackReason, rolledBackToVersion } = event.release;
    const heading = `${repo.name} ${version}`;
    const fields = requirements.map((item) => ({
      label: item.key,
      value: `${item.title} · ${REQUIREMENT_STATUS_META[item.overallStatus].label}`,
    }));
    switch (event.triggerEvent) {
      case 'RELEASE_ROLLED_BACK':
        return {
          headerTitle: `回滚告警 · ${heading}`,
          headerTemplate: 'red',
          markdownContent: `**${heading}** 已回滚，请确认线上状态并安排修复。\n${rollbackReason}`,
          fields: [
            // defensive-ok: The first release has no previous published version.
            { label: '回滚目标', value: rolledBackToVersion ?? '无历史发布版本' },
            ...fields,
          ],
        };
      case 'BACK_MERGE_REQUIRED':
        return {
          headerTitle: `待反合 · ${heading}`,
          headerTemplate: 'orange',
          markdownContent: `请将 **${stableBranch}** 反合至 **${trunkBranch}**，同步 ${version} 的变更。`,
          fields: [{ label: '反合方向', value: `${stableBranch} → ${trunkBranch}` }],
        };
      case 'RELEASE_PUBLISHED':
      case 'HOTFIX_PUBLISHED': {
        const hotfix = event.triggerEvent === 'HOTFIX_PUBLISHED';
        return {
          headerTitle: `${hotfix ? 'Hotfix 修复上线' : '版本发布完成'} · ${heading}`,
          headerTemplate: hotfix ? 'purple' : 'green',
          markdownContent: `**${heading}** 已发布，共交付 **${requirements.length}** 项需求。\n${notes}`,
          fields: [{ label: '提交', value: event.release.commitSha }, ...fields],
        };
      }
    }
  }

  static message(business: Business, repo: Repository, event: Notice): IMMessagePayload {
    const { provider, targetName, webhookUrl } = business.imConfig;
    const destination = {
      businessId: business.id,
      businessName: business.name,
      provider,
      targetName,
      webhookUrl,
      triggerEvent: event.triggerEvent,
    };
    const cardBase = {
      subtitle: `${business.name} · ${repo.name}`,
      footerNote: `${event.actor} · FDE Release Hub · 飞书发送预览`,
    };

    if (event.triggerEvent === 'REQUIREMENT_STATUS_CHANGED') {
      const { key, title, owner, status, tracks, publishedVersions } = event.requirement;
      const before = REQUIREMENT_STATUS_META[event.before].label;
      const after = REQUIREMENT_STATUS_META[status].label;
      return {
        ...destination,
        requirementKeys: [key],
        releaseVersion: null,
        card: {
          ...cardBase,
          headerTitle: `${key} · ${after}`,
          headerTemplate: 'blue',
          markdownContent: `**${title}**\n${before} → **${after}**`,
          fields: [
            { label: '负责人', value: owner },
            { label: '已发布仓库', value: `${publishedVersions.length}/${tracks.length}` },
            ...tracks.map((track) => ({
              label: track.repoName,
              value: REQUIREMENT_STATUS_META[track.status].label,
            })),
          ],
        },
      };
    }

    if (event.triggerEvent === 'BACK_MERGE_COMPLETED') {
      const { externalMrId, sourceBranch, targetBranch, title } = event.mr;
      return {
        ...destination,
        requirementKeys: [],
        releaseVersion: repo.latestPublishedVersion,
        card: {
          ...cardBase,
          headerTitle: `${repo.name} 已完成反合`,
          headerTemplate: 'turquoise',
          markdownContent: `**${sourceBranch}** 已合入 **${targetBranch}**。`,
          fields: [{ label: `MR !${externalMrId}`, value: title }],
        },
      };
    }

    return {
      ...destination,
      requirementKeys: event.release.requirements.map((item) => item.key),
      releaseVersion: event.release.version,
      card: { ...cardBase, ...this.releaseCard(repo, event) },
    };
  }

  async send(payload: IMMessagePayload): Promise<IMNotificationRecord> {
    const record: IMNotificationRecord = {
      ...payload,
      id: createId('im'),
      deliveryMode: 'DRY_RUN_RECORDED',
      sentAt: nowIso(),
    };
    await this.db.insert(notifications).values(record);
    return record;
  }
}

/** Collect only deliveries enabled for this business and triggered by this operation. */
export class Notifications {
  readonly sent: IMNotificationRecord[] = [];

  constructor(
    private readonly sender: IIMNotificationSender,
    private readonly business: Business,
    private readonly repo: Repository,
  ) {}

  async emit(event: Notice): Promise<void> {
    if (!this.business.imConfig.enabledEvents.includes(event.triggerEvent)) return;
    const message = FeishuAuditDryRunSender.message(this.business, this.repo, event);
    this.sent.push(await this.sender.send(message));
  }
}
