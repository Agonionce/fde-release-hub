import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { apiClient } from '../src/lib/api-client';
import { column, renderWorkspace, sidebarNav } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function openReleases() {
  await renderWorkspace();
  fireEvent.click(within(sidebarNav()).getByRole('button', { name: /版本发布/ }));
  return screen.findByRole('table');
}

describe('Release center & emergency rollback', () => {
  it('lists releases with type/status badges, branch-sync flags and the delivered requirement manifest', async () => {
    const table = await openReleases();
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3));
    expect(within(table).getAllByText('Release 分支')).toHaveLength(2);
    expect(within(table).getAllByText('已发布').length).toBeGreaterThanOrEqual(2);
    expect(within(table).getAllByText('已合入稳定分支')).toHaveLength(2);
    expect(within(table).getAllByText('PAY-101')).toHaveLength(2);

    fireEvent.click(within(table).getAllByRole('button', { name: 'v1.1.0' })[0]!);
    const drawer = await screen.findByRole('dialog', { name: /v1.1.0 版本详情/ });
    expect(await within(drawer).findByText('Release Notes · 需求清单')).toBeInTheDocument();
    expect(within(drawer).getByText('支持跨境多币种收单结算单导出')).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: '紧急版本回滚' })).toBeInTheDocument();
  });

  it('requires a reason, then rolls back and surfaces the rollback alert on the requirement', async () => {
    const spy = vi.spyOn(apiClient, 'rollbackRelease');
    const table = await openReleases();
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3));
    const apiRow = within(table)
      .getAllByRole('row')
      .find((row) => within(row).queryByText('pay-api'));
    fireEvent.click(within(apiRow!).getByRole('button', { name: '回滚' }));

    const dialog = await screen.findByRole('dialog', { name: '紧急版本回滚' });
    expect(within(dialog).getByText('PAY-101')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /确认回滚 v1.1.0/ }));
    expect(await within(dialog).findByText(/请填写回滚原因/)).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/回滚原因/), { target: { value: 'EUR 精度异常' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /确认回滚 v1.1.0/ }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith('rel_pay_api_110', expect.objectContaining({ reason: 'EUR 精度异常' })));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '紧急版本回滚' })).not.toBeInTheDocument());

    expect(await within(screen.getByRole('table')).findByText('已回滚')).toBeInTheDocument();
    expect(await screen.findByText('1 个需求因版本回滚待重发')).toBeInTheDocument();
    // Feishu red alert card pops as a toast.
    expect(await screen.findByRole('article', { name: /版本紧急回滚：pay-api v1.1.0/ })).toBeInTheDocument();

    fireEvent.click(within(sidebarNav()).getByRole('button', { name: /需求/ }));
    const card = await column('已合入').findByRole('button', { name: /PAY-101/ });
    expect(within(card).getByText('回滚待重发')).toBeInTheDocument();
  });

  it('shows a contract error inside the dialog when the backend rejects the rollback', async () => {
    vi.spyOn(apiClient, 'rollbackRelease').mockRejectedValueOnce(new Error('仅「已发布」版本可回滚'));
    const table = await openReleases();
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3));
    fireEvent.click(within(table).getAllByRole('button', { name: '回滚' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: '紧急版本回滚' });
    fireEvent.change(within(dialog).getByLabelText(/回滚原因/), { target: { value: 'x' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /确认回滚/ }));
    expect(await within(dialog).findByText('回滚失败')).toBeInTheDocument();
    expect(within(dialog).getByText('仅「已发布」版本可回滚')).toBeInTheDocument();
  });
});
