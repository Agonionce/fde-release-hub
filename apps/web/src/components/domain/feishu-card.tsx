import { Fragment, type ReactNode } from 'react';
import { Bot } from 'lucide-react';
import type { IMNotificationRecord } from '@fde/shared';
import { feishuTemplate, TRIGGER_EVENT_LABEL } from '../../lib/presentation';
import { cn, formatDateTime } from '../../lib/utils';
import { useTheme } from '../../state/theme';

/**
 * Renders the subset of Feishu card markdown the backend emits (`**bold**`, `` `code` ``,
 * line breaks) as React nodes — never via innerHTML.
 */
export function renderFeishuMarkdown(source: string): ReactNode[] {
  return source.split('\n').map((line, lineIndex, lines) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
    return (
      <Fragment key={lineIndex}>
        {parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={i} className="font-semibold text-ink">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code key={i} className="rounded bg-rail px-1 py-px font-mono text-[12px] text-ink-2">
                {part.slice(1, -1)}
              </code>
            );
          }
          return <Fragment key={i}>{part}</Fragment>;
        })}
        {lineIndex < lines.length - 1 ? <br /> : null}
      </Fragment>
    );
  });
}

/** The interactive card itself (header template bar, markdown, fields, tags, footer). */
export function FeishuCard({
  record,
  compact = false,
  meta,
  className,
}: {
  record: IMNotificationRecord;
  compact?: boolean;
  /** Compact-only footer line (e.g. which group the toast was delivered to). */
  meta?: ReactNode;
  className?: string;
}) {
  const { resolvedTheme } = useTheme();
  const template = feishuTemplate(record.card.headerTemplate, resolvedTheme);
  const tags = [
    TRIGGER_EVENT_LABEL[record.triggerEvent],
    ...(record.releaseVersion ? [record.releaseVersion] : []),
    ...record.requirementKeys,
  ];

  return (
    <article
      aria-label={record.card.headerTitle}
      className={cn('overflow-hidden rounded-lg border border-line bg-elevated shadow-card', className)}
    >
      <div style={{ backgroundColor: template.bar }} className="h-[3px]" aria-hidden />
      <header style={{ backgroundColor: template.header }} className={cn('px-3', compact ? 'py-2' : 'py-2.5')}>
        <h4 style={{ color: template.title }} className="text-[14px] font-semibold leading-5">
          {record.card.headerTitle}
        </h4>
        {record.card.subtitle ? <p className="mt-0.5 text-xs text-ink-3">{record.card.subtitle}</p> : null}
      </header>
      <div className={cn('space-y-2.5 px-3 text-[13px] leading-[21px] text-ink', compact ? 'py-2' : 'py-3')}>
        <p className={cn(compact && 'line-clamp-3')}>{renderFeishuMarkdown(record.card.markdownContent)}</p>
        {record.card.fields.length > 0 && !compact ? (
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 border-t border-line pt-2.5 sm:grid-cols-2">
            {record.card.fields.map((field) => (
              <div key={`${field.label}-${field.value}`} className={cn('min-w-0', field.value.length > 28 && 'sm:col-span-2')}>
                <dt className="text-xs text-ink-3">{field.label}</dt>
                <dd className="whitespace-pre-line break-words font-medium">{field.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="flex flex-wrap gap-1">
          {tags.map((tag) => (
            <span key={tag} className="rounded bg-rail px-1.5 py-px text-2xs text-ink-3">
              {tag}
            </span>
          ))}
        </div>
      </div>
      {!compact ? (
        <footer className="flex items-center justify-between gap-2 border-t border-line px-3 py-1.5 text-2xs text-ink-3">
          <span className="truncate">{record.card.footerNote}</span>
          <span className="shrink-0 tabular-nums">{formatDateTime(record.sentAt)}</span>
        </footer>
      ) : meta ? (
        <footer className="flex items-center gap-1.5 border-t border-line px-3 py-1.5 text-2xs text-ink-3">{meta}</footer>
      ) : null}
    </article>
  );
}

/** A chat-row wrapper: bot avatar + sender + delivery mode, like a Feishu group message. */
export function FeishuMessage({ record }: { record: IMNotificationRecord }) {
  return (
    <div className="flex gap-2.5">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-white">
        <Bot className="h-4 w-4" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-baseline gap-x-2 text-xs">
          <span className="font-medium text-ink-2">FDE Release Bot</span>
          <span className="rounded bg-brand-soft px-1 text-2xs font-medium leading-4 text-brand-ink">机器人</span>
          <span className="text-ink-3 tabular-nums">{formatDateTime(record.sentAt)}</span>
          <span className="text-ink-3">
            {record.deliveryMode === 'DRY_RUN_RECORDED' ? 'Dry-Run 已记录' : '已投递'}
          </span>
        </div>
        <FeishuCard record={record} />
      </div>
    </div>
  );
}
