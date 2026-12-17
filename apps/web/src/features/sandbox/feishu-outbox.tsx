import { useMemo, useState } from 'react';
import { Inbox, LoaderCircle, MessageSquare, Webhook } from 'lucide-react';
import type { IMTriggerEventType } from '@fde/shared';
import { EventTimeline } from '../../components/domain/event-timeline';
import { FeishuMessage } from '../../components/domain/feishu-card';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/feedback';
import { SegmentedControl } from '../../components/ui/form';
import { apiClient } from '../../lib/api-client';
import { TRIGGER_EVENT_LABEL } from '../../lib/presentation';
import { useResource } from '../../lib/use-resource';
import { cn } from '../../lib/utils';
import { useWorkspace } from '../../state/workspace';

export function FeishuOutbox() {
  const ws = useWorkspace();
  const business = ws.activeBusiness;
  const businessId = ws.activeBusinessId;
  const [filter, setFilter] = useState<IMTriggerEventType | 'ALL'>('ALL');
  const resource = useResource(businessId ? () => apiClient.listNotifications(businessId) : null, [ws.revision], businessId ?? '');
  const records = resource.data;
  const counts = useMemo(() => {
    const map = new Map<IMTriggerEventType, number>();
    records?.forEach((r) => map.set(r.triggerEvent, (map.get(r.triggerEvent) ?? 0) + 1));
    return map;
  }, [records]);
  const visible = records?.filter((r) => filter === 'ALL' || r.triggerEvent === filter);

  return (
    <div className="flex min-h-0 flex-col">
      <div className="border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3370FF] text-white" aria-hidden>
            <MessageSquare className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{business?.imConfig.targetName ?? '飞书群'}</p>
            <p className="text-2xs text-ink-3">
              {business ? `飞书 · 已订阅 ${business.imConfig.enabledEvents.length}/6 类事件 · Dry-Run 审计` : '—'}
            </p>
          </div>
          {resource.refreshing ? <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ink-3" aria-label="刷新中" /> : null}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1" role="tablist" aria-label="按触发事件筛选">
          {(['ALL', ...counts.keys()] as Array<IMTriggerEventType | 'ALL'>).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={cn(
                'rounded-full border px-2 py-0.5 text-2xs transition-colors duration-150',
                filter === key ? 'border-brand bg-brand-soft text-brand-ink' : 'border-line bg-white text-ink-3 hover:text-ink'
              )}
            >
              {key === 'ALL' ? `全部 ${records?.length ?? 0}` : `${TRIGGER_EVENT_LABEL[key]} ${counts.get(key)}`}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F5F6F7] px-4 py-4">
        {resource.loading ? (
          [0, 1].map((i) => (
            <div key={i} className="flex gap-2.5">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="w-1/3" />
                <Skeleton className="h-28 w-full rounded-lg" />
              </div>
            </div>
          ))
        ) : resource.error && !records ? (
          <ErrorState error={resource.error} onRetry={resource.reload} title="通知加载失败" />
        ) : !visible || visible.length === 0 ? (
          <EmptyState
            icon={<Inbox className="h-4 w-4" />}
            title="暂无飞书消息"
            description="执行剧本步骤或发送 Webhook 后，状态流转、发版、回滚等卡片会出现在这里。"
          />
        ) : (
          visible.map((record) => <FeishuMessage key={record.id} record={record} />)
        )}
      </div>
    </div>
  );
}

export function GitEventStream() {
  const ws = useWorkspace();
  const businessId = ws.activeBusinessId;
  const resource = useResource(businessId ? () => apiClient.listWebhookEvents(businessId) : null, [ws.revision], businessId ?? '');
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
      {resource.loading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : resource.error && !resource.data ? (
        <ErrorState error={resource.error} onRetry={resource.reload} title="事件流加载失败" />
      ) : !resource.data || resource.data.length === 0 ? (
        <EmptyState icon={<Webhook className="h-4 w-4" />} title="暂无 Git 事件" description="发送的 Webhook 会按时间倒序显示在这里。" />
      ) : (
        <EventTimeline items={resource.data} />
      )}
    </div>
  );
}

export function SandboxSidePanel() {
  const [tab, setTab] = useState<'im' | 'events'>('im');
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-white shadow-card">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <SegmentedControl
          label="输出面板"
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'im', label: '飞书消息预览' },
            { value: 'events', label: 'Git 事件流' },
          ]}
        />
      </div>
      {tab === 'im' ? <FeishuOutbox /> : <GitEventStream />}
    </div>
  );
}
