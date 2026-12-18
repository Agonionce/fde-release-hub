import { describe, expect, it, vi, afterEach } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { column, renderWorkspace, sidebarNav } from './helpers';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('Workspace shell & requirements view (mock engine)', () => {
  it('renders the business switcher with workflow badges, stats and the five canonical kanban columns', async () => {
    await renderWorkspace();

    expect(screen.getByText('FDE Release Hub')).toBeInTheDocument();
    const pay = screen.getByRole('button', { name: /支付核心交易线/ });
    expect(within(pay).getAllByText('PAY').length).toBeGreaterThan(0);
    expect(within(pay).getByText('分支')).toBeInTheDocument();
    expect(within(pay).getByText('1/4 已发布')).toBeInTheDocument();
    const grw = screen.getByRole('button', { name: /增长活动引擎/ });
    expect(within(grw).getByText('主干')).toBeInTheDocument();

    for (const label of ['开发中', '测试中', '待合入', '已合入', '已发布']) {
      expect(column(label)).toBeTruthy();
    }
    // Shortest-plank: PAY-102 sits in 测试中 because pay-web is still testing while pay-api merged.
    const card = column('测试中').getByRole('button', { name: /PAY-102/ });
    expect(within(card).getByRole('img', { name: /pay-api: 已合入 · pay-web: 测试中/ })).toBeInTheDocument();
    expect(within(card).getByText('0/2')).toBeInTheDocument();
    // Published version attribution on PAY-101.
    const released = column('已发布').getByRole('button', { name: /PAY-101/ });
    expect(within(released).getByText('pay-api@v1.1.0')).toBeInTheDocument();
  });

  it('switches to the table view and filters by repository, search and rollback alerts', async () => {
    await renderWorkspace();
    fireEvent.click(screen.getByRole('tab', { name: /表格/ }));
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(5);

    fireEvent.change(screen.getByRole('combobox', { name: '按仓库筛选' }), { target: { value: 'repo_pay_web' } });
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3));

    fireEvent.change(screen.getByRole('searchbox', { name: '搜索需求' }), { target: { value: '分账' } });
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2), { timeout: 1500 });

    fireEvent.click(screen.getByRole('button', { name: '清除筛选' }));
    fireEvent.click(screen.getByRole('button', { name: '仅回滚告警' }));
    expect(await screen.findByText('没有符合筛选条件的需求')).toBeInTheDocument();
  });

  it('opens the requirement drawer with per-repo MR badges, version attribution and the event timeline', async () => {
    await renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /PAY-101/ }));
    const drawer = await screen.findByRole('dialog', { name: /PAY-101 需求详情/ });
    expect(await within(drawer).findByText('仓库轨迹')).toBeInTheDocument();
    expect(within(drawer).getAllByText('CI 通过').length).toBeGreaterThan(0);
    expect(within(drawer).getAllByText('评审通过').length).toBeGreaterThan(0);
    expect(within(drawer).getByText('版本归因')).toBeInTheDocument();
    expect(within(drawer).getAllByText('当前线上')).toHaveLength(2);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('creates a requirement with expected multi-repo tracks and validates the form', async () => {
    await renderWorkspace();
    fireEvent.click(screen.getByRole('button', { name: /新建需求/ }));
    const dialog = await screen.findByRole('dialog', { name: '新建需求' });
    fireEvent.click(within(dialog).getByRole('button', { name: '创建需求' }));
    expect(await within(dialog).findByText('请填写需求标题')).toBeInTheDocument();
    expect(within(dialog).getByText('至少选择 1 个预期涉及的仓库')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/需求标题/), { target: { value: '商户后台批量退款' } });
    fireEvent.change(within(dialog).getByLabelText(/需求编号/), { target: { value: 'GRW-9' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /pay-api/ }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /pay-web/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: '创建需求' }));
    expect(await within(dialog).findByText('需以 PAY- 开头')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/需求编号/), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '创建需求' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新建需求' })).not.toBeInTheDocument());
    const card = await column('开发中').findByRole('button', { name: /PAY-105 商户后台批量退款/ });
    expect(within(card).getByText('0/2')).toBeInTheDocument();
  });

  it('focuses the requirement search with "/" unless the user is typing in a field', async () => {
    await renderWorkspace();
    const search = screen.getByRole('searchbox', { name: '搜索需求' });
    expect(search).toHaveAttribute('aria-keyshortcuts', '/');

    const status = screen.getByRole('combobox', { name: '按状态筛选' });
    status.focus();
    fireEvent.keyDown(status, { key: '/' });
    expect(search).not.toHaveFocus();

    fireEvent.keyDown(document.body, { key: '/' });
    expect(search).toHaveFocus();
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(search).not.toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: /PAY-101/ }));
    await screen.findByRole('dialog', { name: /PAY-101 需求详情/ });
    fireEvent.keyDown(document.body, { key: '/' });
    expect(search).not.toHaveFocus();
  });

  it('navigates between workspace views', async () => {
    await renderWorkspace();
    fireEvent.click(within(sidebarNav()).getByRole('button', { name: /版本发布/ }));
    expect(await screen.findByRole('heading', { name: '版本发布' })).toBeInTheDocument();
    fireEvent.click(within(sidebarNav()).getByRole('button', { name: /模拟沙盒/ }));
    expect(await screen.findByRole('heading', { name: '模拟沙盒' })).toBeInTheDocument();
  });
});
