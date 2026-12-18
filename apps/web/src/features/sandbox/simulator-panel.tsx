import { useState } from 'react';
import { BookOpenCheck, FlaskConical, Maximize2, Webhook, X } from 'lucide-react';
import { IconButton } from '../../components/ui/button';
import { SegmentedControl } from '../../components/ui/form';
import { useWorkspace } from '../../state/workspace';
import { PlaybookRunner, ResetDemoButton } from './playbook-runner';
import { WebhookComposer } from './webhook-composer';

/**
 * Non-modal simulator dock. On wide screens it sits beside the board (the board reflows), so a PM
 * can click through playbook steps and watch cards move and Feishu cards pop in the same viewport.
 */
export function SimulatorPanel() {
  const ws = useWorkspace();
  const [tab, setTab] = useState<'playbook' | 'composer'>('playbook');
  if (!ws.simulatorOpen) return null;

  return (
    <aside
      aria-label="模拟器"
      className="fixed inset-y-0 right-0 z-30 flex w-full max-w-[400px] animate-sheet-in flex-col border-l border-line bg-canvas shadow-overlay lg:static lg:z-auto lg:w-[340px] lg:shrink-0 lg:shadow-none xl:w-[380px]"
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-3">
        <FlaskConical className="h-4 w-4 text-brand" aria-hidden />
        <h2 className="text-sm font-semibold text-ink">模拟器</h2>
        <div className="ml-auto flex items-center gap-1">
          <IconButton
            label="在模拟沙盒中打开"
            onClick={() => {
              ws.setView('sandbox');
              ws.setSimulatorOpen(false);
            }}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton label="关闭模拟器" onClick={() => ws.setSimulatorOpen(false)}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <SegmentedControl
          label="模拟方式"
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'playbook', label: '剧本', icon: <BookOpenCheck className="h-3.5 w-3.5" aria-hidden /> },
            { value: 'composer', label: 'Webhook', icon: <Webhook className="h-3.5 w-3.5" aria-hidden /> },
          ]}
        />
        <div className="ml-auto">
          <ResetDemoButton size="xs" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === 'playbook' ? <PlaybookRunner compact /> : <WebhookComposer compact />}
      </div>
    </aside>
  );
}
