import { useState } from 'react';
import { BookOpenCheck, Webhook } from 'lucide-react';
import { SegmentedControl } from '../../components/ui/form';
import { PageHeader } from '../shell/page-header';
import { SandboxSidePanel } from './feishu-outbox';
import { PlaybookRunner, ResetDemoButton } from './playbook-runner';
import { WebhookComposer } from './webhook-composer';

export function SandboxView() {
  const [tab, setTab] = useState<'playbook' | 'composer'>('playbook');
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="模拟沙盒" actions={<ResetDemoButton />} />
      <div className="min-h-0 flex-1 overflow-auto lg:overflow-hidden">
        <div className="grid gap-4 p-3 sm:p-4 lg:h-full lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
          <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card">
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2">
              <SegmentedControl
                label="模拟方式"
                size="sm"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'playbook', label: '场景剧本', icon: <BookOpenCheck className="h-3.5 w-3.5" aria-hidden /> },
                  { value: 'composer', label: '自定义 Webhook', icon: <Webhook className="h-3.5 w-3.5" aria-hidden /> },
                ]}
              />
              <p className="hidden text-2xs text-ink-3 md:block">
                {tab === 'playbook' ? '按步骤推送 Git 事件，观察状态机、版本与飞书卡片的联动。' : '手工构造标准事件或 GitLab 原始 Webhook，校验通过后推送。'}
              </p>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{tab === 'playbook' ? <PlaybookRunner /> : <WebhookComposer />}</div>
          </section>
          <div className="min-h-[520px] lg:min-h-0">
            <SandboxSidePanel />
          </div>
        </div>
      </div>
    </div>
  );
}
