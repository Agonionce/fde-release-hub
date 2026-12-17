import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { apiClient } from '../src/lib/api-client';
import { column, renderWorkspace, sidebarNav } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('Simulator: playbook runner, webhook composer, Feishu outbox', () => {
  it('runs a playbook step from the docked simulator while the board updates beside it', async () => {
    await renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /模拟器/, pressed: false }));
    const panel = await screen.findByRole('complementary', { name: '模拟器' });

    // The PAY playbook (cross-repo branch release) is preselected for the active business.
    const run = await within(panel).findByRole('button', { name: '执行第 1 步' });
    fireEvent.click(run);

    expect(await within(panel).findByText(/fe-lead 更新 MR !94/)).toBeInTheDocument();
    expect(within(panel).getByText('1/5 步完成')).toBeInTheDocument();
    // PAY-102 crosses from 测试中 to 待合入 on the board (shortest plank rises).
    await waitFor(() => expect(column('待合入').getByRole('button', { name: /PAY-102/ })).toBeInTheDocument());
    // Feishu status-change card pops in.
    expect(await screen.findByRole('article', { name: /需求状态流转：PAY-102/ })).toBeInTheDocument();
  });

  it('auto-plays the rollback + hotfix playbook end to end in the sandbox view', async () => {
    await renderWorkspace();
    fireEvent.click(within(sidebarNav()).getByRole('button', { name: /模拟沙盒/ }));
    fireEvent.click(await screen.findByRole('tab', { name: /线上版本紧急回滚/ }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fireEvent.click(screen.getByRole('button', { name: '自动播放' }));
      await waitFor(() => expect(screen.getByText('3/3 步完成')).toBeInTheDocument(), { timeout: 5000 });
    } finally {
      vi.useRealTimers();
    }
    const outbox = screen.getByRole('tablist', { name: '按触发事件筛选' });
    expect(await within(outbox).findByRole('tab', { name: /Hotfix 发布 1/ })).toBeInTheDocument();
    expect(within(outbox).getByRole('tab', { name: /版本回滚 1/ })).toBeInTheDocument();
    expect(screen.getAllByRole('article', { name: /Hotfix 发布完成：pay-api v1.1.1/ }).length).toBeGreaterThan(0);
  });

  it('validates composer payloads with the shared schema and sends normalized + GitLab webhooks', async () => {
    const ingest = vi.spyOn(apiClient, 'ingestNormalizedWebhook');
    const gitlab = vi.spyOn(apiClient, 'ingestGitLabWebhook');
    await renderWorkspace();
    fireEvent.click(within(sidebarNav()).getByRole('button', { name: /模拟沙盒/ }));
    fireEvent.click(await screen.findByRole('tab', { name: /自定义 Webhook/ }));

    const send = await screen.findByRole('button', { name: '发送 Webhook' });
    const title = await screen.findByLabelText('MR 标题');
    expect((title as HTMLInputElement).value).toMatch(/^feat\(PAY-\d+\)/);

    fireEvent.change(title, { target: { value: '' } });
    expect(await screen.findByText(/title：/)).toBeInTheDocument();
    expect(send).toBeDisabled();

    fireEvent.change(title, { target: { value: 'feat(PAY-104): Apple Pay token verify' } });
    fireEvent.change(screen.getByLabelText('源分支'), { target: { value: 'feat/PAY-104-applepay' } });
    await waitFor(() => expect(send).toBeEnabled());
    fireEvent.click(send);
    await waitFor(() => expect(ingest).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'mr.opened', repoId: 'repo_pay_api' })));
    expect(await screen.findByText(/已处理 1 个事件/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'GitLab 原始 JSON' }));
    const raw = screen.getByLabelText('GitLab Webhook Payload');
    fireEvent.change(raw, { target: { value: '{ "object_kind": ' } });
    expect(await screen.findByText(/JSON 语法错误/)).toBeInTheDocument();
    fireEvent.change(raw, {
      target: {
        value: JSON.stringify({ object_kind: 'tag_push', user_name: 'bot', ref: 'refs/tags/v1.3.0', checkout_sha: 'abcdef12' }),
      },
    });
    await waitFor(() => expect(screen.getByRole('button', { name: '发送 Webhook' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: '发送 Webhook' }));
    await waitFor(() => expect(gitlab).toHaveBeenCalledWith('repo_pay_api', expect.objectContaining({ object_kind: 'tag_push' })));
  });

  it('resets the demo environment only after a confirming second click', async () => {
    const reset = vi.spyOn(apiClient, 'resetDemoData');
    await renderWorkspace();
    fireEvent.click(within(sidebarNav()).getByRole('button', { name: /模拟沙盒/ }));
    const button = await screen.findByRole('button', { name: '重置演示环境' });
    fireEvent.click(button);
    expect(reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '再次点击确认重置' }));
    await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('演示环境已重置')).toBeInTheDocument();
  });
});
