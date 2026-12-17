import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { apiClient } from '../src/lib/api-client';
import { renderWorkspace } from './helpers';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function openWizard() {
  await renderWorkspace();
  fireEvent.click(screen.getByRole('button', { name: '新建业务快捷接入' }));
  return screen.findByRole('dialog', { name: '新建业务快捷接入' });
}

describe('新建业务快捷接入 onboarding', () => {
  it('prefills branch/tag rules from the chosen workflow preset', async () => {
    const dialog = await openWizard();
    fireEvent.click(within(dialog).getByRole('button', { name: /分支与 Tag 规则/ }));
    expect(within(dialog).getByLabelText('开发主干分支')).toHaveValue('main');
    expect(within(dialog).getByLabelText('发布 Tag 正则')).toHaveValue('^build-\\d{6}\\.\\d+$');

    fireEvent.click(within(dialog).getByRole('radio', { name: /分支发布/ }));
    expect(within(dialog).getByLabelText('开发主干分支')).toHaveValue('develop');
    expect(within(dialog).getByLabelText('发布 Tag 正则')).toHaveValue('^v?\\d+\\.\\d+\\.\\d+(?:-[A-Za-z0-9.]+)?$');
    expect(within(dialog).getByLabelText('工作流')).toHaveValue('BRANCH_RELEASE');

    fireEvent.change(within(dialog).getByLabelText('试一试 Tag 是否命中规则'), { target: { value: 'v2.3.0' } });
    expect(within(dialog).getByText('命中，将触发发布')).toBeInTheDocument();
  });

  it('validates key format, duplicates and repository names before calling the API', async () => {
    const create = vi.spyOn(apiClient, 'createBusiness');
    const dialog = await openWizard();
    fireEvent.change(within(dialog).getByLabelText(/业务标识/), { target: { value: 'PAY' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '创建并接入' }));
    expect(await within(dialog).findByText('业务标识 PAY 已存在')).toBeInTheDocument();
    expect(within(dialog).getByText('请填写业务名称')).toBeInTheDocument();
    expect(within(dialog).getByText('请填写仓库名')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('creates the business, binds every repository via addRepository and switches to it', async () => {
    const create = vi.spyOn(apiClient, 'createBusiness');
    const addRepo = vi.spyOn(apiClient, 'addRepository');
    const dialog = await openWizard();

    fireEvent.change(within(dialog).getByLabelText(/业务标识/), { target: { value: 'ops' } });
    fireEvent.change(within(dialog).getByLabelText(/业务名称/), { target: { value: '运维效能平台' } });
    fireEvent.click(within(dialog).getByRole('radio', { name: /分支发布/ }));
    fireEvent.change(within(dialog).getByLabelText('仓库 1'), { target: { value: 'ops-api' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '添加仓库' }));
    fireEvent.change(within(dialog).getByLabelText('仓库 2'), { target: { value: 'ops-web' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /需求状态变更/ }));
    expect(within(dialog).getByLabelText(/仓库 1 地址/)).toHaveValue('https://gitlab.internal/ops/ops-api');

    fireEvent.click(within(dialog).getByRole('button', { name: '创建并接入' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新建业务快捷接入' })).not.toBeInTheDocument());

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        key: 'OPS',
        name: '运维效能平台',
        imConfig: expect.objectContaining({ targetName: '运维效能平台研发发布群' }),
      })
    );
    expect(create.mock.calls[0]![0].imConfig!.enabledEvents).not.toContain('REQUIREMENT_STATUS_CHANGED');
    expect(addRepo).toHaveBeenCalledTimes(2);
    expect(addRepo.mock.calls[1]![1]).toMatchObject({ name: 'ops-web', workflowMode: 'BRANCH_RELEASE' });
    expect(addRepo.mock.calls[1]![1].workflowConfig?.trunkBranch).toBe('develop');

    const opsRow = await screen.findByRole('button', { name: /运维效能平台/ });
    await waitFor(() => expect(opsRow).toHaveAttribute('aria-current', 'true'));
    expect(await screen.findByText('已接入业务 OPS · 运维效能平台')).toBeInTheDocument();
  });
});
