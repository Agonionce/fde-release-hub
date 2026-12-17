import { Bot, CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { FeishuCard } from '../../components/domain/feishu-card';
import { IconButton } from '../../components/ui/button';
import { cn } from '../../lib/utils';
import { useWorkspace, type ToastItem } from '../../state/workspace';

function MessageToast({ toast }: { toast: Extract<ToastItem, { kind: 'success' | 'error' | 'info' }> }) {
  const Icon = toast.kind === 'success' ? CircleCheck : toast.kind === 'error' ? CircleAlert : Info;
  return (
    <div
      role={toast.kind === 'error' ? 'alert' : 'status'}
      className="flex items-start gap-2.5 rounded-lg border border-line bg-white px-3 py-2.5 shadow-overlay"
    >
      <Icon
        className={cn(
          'mt-0.5 h-4 w-4 shrink-0',
          toast.kind === 'success' && 'text-st-rel',
          toast.kind === 'error' && 'text-alert',
          toast.kind === 'info' && 'text-brand'
        )}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{toast.title}</p>
        {toast.description ? <p className="mt-0.5 line-clamp-3 text-xs text-ink-3">{toast.description}</p> : null}
      </div>
    </div>
  );
}

export function ToastViewport() {
  const ws = useWorkspace();
  // While the simulator is docked, toasts stack over the dock (never over the board the user is
  // watching) and only the newest two stay visible.
  const docked = ws.simulatorOpen && ws.view !== 'sandbox';
  const visible = docked ? ws.toasts.slice(-2) : ws.toasts;
  return (
    <div
      aria-live="polite"
      className={cn(
        'pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2',
        docked && 'lg:w-[308px] xl:w-[348px]'
      )}
    >
      {visible.map((toast) => (
        <div key={toast.id} className="pointer-events-auto relative animate-toast-in">
          {toast.kind === 'feishu' ? (
            <FeishuCard
              record={toast.record}
              compact
              className="shadow-overlay"
              meta={
                <>
                  <Bot className="h-3 w-3 shrink-0 text-[#3370FF]" aria-hidden />
                  <span className="truncate">FDE Release Bot → {toast.record.targetName}</span>
                </>
              }
            />
          ) : (
            <MessageToast toast={toast} />
          )}
          <IconButton
            label="关闭通知"
            size="sm"
            className="absolute right-1.5 top-2 bg-transparent"
            onClick={() => ws.dismissToast(toast.id)}
          >
            <X className="h-3 w-3" />
          </IconButton>
        </div>
      ))}
    </div>
  );
}
