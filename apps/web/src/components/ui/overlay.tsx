import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { IconButton } from './button';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Esc-to-close, initial focus, Tab focus containment and focus restore for modal surfaces.
 */
function useModalBehaviour(
  open: boolean,
  panelRef: RefObject<HTMLDivElement | null>,
  onClose: () => void,
  initialFocusRef?: RefObject<HTMLElement | null>
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusTarget =
      initialFocusRef?.current ?? panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel;
    focusTarget?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (!panelRef.current) return;
      const topmost = Array.from(document.querySelectorAll('[data-modal-panel]')).pop();
      if (topmost !== panelRef.current) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => n.offsetParent !== null || n === document.activeElement
      );
      if (nodes.length === 0) return;
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open, panelRef, initialFocusRef]);
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'default' | 'danger';
  /** Prevent dismiss while a mutation is in flight. */
  dismissible?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

const DIALOG_WIDTH = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-4xl' } as const;

export function Dialog({
  open,
  onClose,
  title,
  description,
  icon,
  children,
  footer,
  size = 'md',
  tone = 'default',
  dismissible = true,
  initialFocusRef,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const safeClose = () => {
    if (dismissible) onClose();
  };
  useModalBehaviour(open, panelRef, safeClose, initialFocusRef);
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto px-4 py-[8vh]">
      <div className="fixed inset-0 animate-fade-in bg-[#1F2329]/35" onMouseDown={safeClose} aria-hidden />
      <div
        ref={panelRef}
        data-modal-panel
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'relative w-full animate-dialog-in rounded-xl border border-line bg-white shadow-overlay focus:outline-none',
          DIALOG_WIDTH[size]
        )}
      >
        <div
          className={cn(
            'flex items-start gap-3 border-b px-5 pb-4 pt-5',
            tone === 'danger' ? 'border-alert-line' : 'border-line'
          )}
        >
          {icon ? (
            <div
              className={cn(
                'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                tone === 'danger' ? 'bg-alert-soft text-alert' : 'bg-brand-soft text-brand'
              )}
            >
              {icon}
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold text-ink">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-1 text-sm text-ink-3">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton label="关闭" onClick={safeClose} disabled={!dismissible} className="-mr-1.5 -mt-1">
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t border-line bg-canvas px-5 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name for the sheet. */
  label: string;
  header: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: 'md' | 'lg';
}

export function Sheet({ open, onClose, label, header, children, footer, width = 'lg' }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useModalBehaviour(open, panelRef, onClose);
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 animate-fade-in bg-[#1F2329]/25" onMouseDown={onClose} aria-hidden />
      <div
        ref={panelRef}
        data-modal-panel
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn(
          'absolute inset-y-0 right-0 flex w-full animate-sheet-in flex-col border-l border-line bg-white shadow-overlay focus:outline-none',
          width === 'lg' ? 'max-w-[640px]' : 'max-w-[480px]'
        )}
      >
        <div className="relative shrink-0 border-b border-line px-5 py-4">
          {header}
          <IconButton label="关闭详情" onClick={onClose} className="absolute right-3 top-3">
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer ? <div className="shrink-0 border-t border-line bg-canvas px-5 py-3">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}
