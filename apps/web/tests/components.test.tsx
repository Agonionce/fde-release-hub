import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { DEMO_NOTIFICATIONS, DEMO_REQUIREMENTS, type RequirementSummary } from '@fde/shared';
import { FeishuCard, renderFeishuMarkdown } from '../src/components/domain/feishu-card';
import { PlankGauge, trackSummaryText } from '../src/components/domain/plank-gauge';
import { RequirementCard } from '../src/features/requirements/requirement-card';
import { bumpVersion, formatRelativeTime, suggestTrunkTag } from '../src/lib/utils';

function requirement(key: string): RequirementSummary {
  const found = DEMO_REQUIREMENTS.find((r) => r.key === key);
  if (!found) throw new Error(key);
  return structuredClone(found);
}

describe('PlankGauge (shortest-plank signature)', () => {
  it('describes every repo plank and the aggregate in its accessible name', () => {
    const req = requirement('PAY-102');
    render(<PlankGauge tracks={req.tracks} />);
    const gauge = screen.getByRole('img');
    expect(gauge).toHaveAccessibleName(/pay-api: 已合入 · pay-web: 测试中；整体 测试中（0\/2 仓已发布）/);
    expect(screen.getByText(/最短板/)).toHaveTextContent('最短板 pay-web');
  });

  it('marks a rolled-back track and handles requirements without repos', () => {
    const req = requirement('PAY-101');
    req.tracks[0]!.status = 'MERGED';
    req.tracks[0]!.rollbackInfo = {
      rolledBackFromVersion: 'v1.1.0',
      rolledBackToVersion: null,
      reason: 'EUR rounding',
      occurredAt: '2026-12-17T00:00:00.000Z',
    };
    const { rerender } = render(<PlankGauge tracks={req.tracks} variant="detail" />);
    expect(screen.getByText('已合入 · 回滚')).toBeInTheDocument();
    expect(trackSummaryText(req.tracks)).toBe('pay-api: 已合入 · pay-web: 已发布');
    rerender(<PlankGauge tracks={[]} />);
    expect(screen.getByText('尚未关联仓库，等待首个 Git 事件')).toBeInTheDocument();
  });
});

describe('RequirementCard', () => {
  it('shows published version pills per repo', () => {
    render(<RequirementCard requirement={requirement('PAY-101')} flashing={false} onOpen={() => undefined} />);
    expect(screen.getByText('pay-api@v1.1.0')).toBeInTheDocument();
    expect(screen.getByText('pay-web@v1.1.0')).toBeInTheDocument();
    expect(screen.queryByText('回滚待重发')).not.toBeInTheDocument();
  });

  it('raises a prominent rollback strip with the rolled-back version', () => {
    const req = requirement('PAY-101');
    req.hasRollbackAlert = true;
    req.publishedVersions = req.publishedVersions.filter((v) => v.repoName !== 'pay-api');
    req.tracks[0] = {
      ...req.tracks[0]!,
      status: 'MERGED',
      publishedVersion: null,
      publishedReleaseId: null,
      rollbackInfo: { rolledBackFromVersion: 'v1.1.0', rolledBackToVersion: 'v1.0.0', reason: 'x', occurredAt: '2026-12-17T00:00:00.000Z' },
    };
    render(<RequirementCard requirement={req} flashing onOpen={() => undefined} />);
    const card = screen.getByRole('button', { name: /PAY-101/ });
    const strip = within(card).getByRole('note');
    expect(strip).toHaveTextContent('回滚待重发v1.1.0→v1.0.0');
    expect(strip).toHaveAttribute('title', expect.stringContaining('pay-api v1.1.0 已回滚 → v1.0.0'));
    expect(card.className).toContain('animate-flash-ring');
  });
});

describe('FeishuCard', () => {
  it('renders header template, markdown emphasis, key-value fields, trigger tags and footer', () => {
    const record = DEMO_NOTIFICATIONS[0]!;
    render(<FeishuCard record={record} />);
    const card = screen.getByRole('article', { name: record.card.headerTitle });
    expect(within(card).getByRole('heading', { name: record.card.headerTitle })).toBeInTheDocument();
    expect(within(card).getByText('pay-web', { selector: 'strong' })).toBeInTheDocument();
    expect(within(card).getByText('main', { selector: 'code' })).toBeInTheDocument();
    expect(within(card).getByText('发布版本')).toBeInTheDocument();
    expect(within(card).getByText('已发布 (2/2 仓已发布)')).toBeInTheDocument();
    expect(within(card).getByText('版本发布')).toBeInTheDocument();
    expect(within(card).getByText(record.card.footerNote)).toBeInTheDocument();
  });

  it('never injects HTML from markdown content', () => {
    render(<p>{renderFeishuMarkdown('**<img src=x onerror=alert(1)>** done')}</p>);
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  });
});

describe('formatting helpers', () => {
  it('formats relative time and suggests next versions/tags', () => {
    const now = new Date('2026-12-17T12:00:00.000Z');
    expect(formatRelativeTime('2026-12-17T11:59:50.000Z', now)).toBe('刚刚');
    expect(formatRelativeTime('2026-12-17T11:30:00.000Z', now)).toBe('30 分钟前');
    expect(formatRelativeTime('2026-12-15T12:00:00.000Z', now)).toBe('2 天前');
    expect(bumpVersion('v1.1.0')).toBe('v1.2.0');
    expect(bumpVersion('v1.1.0', 'patch')).toBe('v1.1.1');
    expect(suggestTrunkTag(2, new Date(2026, 11, 17))).toBe('build-261217.2');
  });
});
