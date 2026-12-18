import { useRef, type KeyboardEvent } from 'react';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { THEME_LABEL, useTheme, type ThemePreference } from '../../state/theme';

const OPTIONS: Array<{ value: ThemePreference; icon: LucideIcon }> = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

function optionTitle(value: ThemePreference, resolved: 'light' | 'dark'): string {
  return value === 'system' ? `跟随系统（当前：${THEME_LABEL[resolved]}）` : THEME_LABEL[value];
}

/**
 * 明亮 / 暗夜 / 跟随系统 — an icon radiogroup with roving tabindex: Tab enters on the checked mode,
 * arrow keys (and Home/End) move and select, as WAI-ARIA radio groups do.
 */
export function ThemeSwitcher({
  label = '主题模式',
  size = 'md',
  className,
}: {
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const { preference, resolvedTheme, setPreference } = useTheme();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = OPTIONS.length - 1;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    if (next === null) return;
    event.preventDefault();
    setPreference(OPTIONS[next]!.value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex shrink-0 items-center rounded-md bg-rail p-0.5', className)}
    >
      {OPTIONS.map(({ value, icon: Icon }, index) => {
        const checked = preference === value;
        const title = optionTitle(value, resolvedTheme);
        return (
          <button
            key={value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={THEME_LABEL[value]}
            title={title}
            tabIndex={checked ? 0 : -1}
            onClick={() => setPreference(value)}
            onKeyDown={(event) => move(event, index)}
            className={cn(
              'inline-flex items-center justify-center rounded transition-colors duration-150',
              size === 'sm' ? 'h-5 w-6' : 'h-6 w-7',
              checked ? 'bg-elevated text-ink shadow-card' : 'text-ink-3 hover:text-ink'
            )}
          >
            <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}

const CYCLE: Record<ThemePreference, ThemePreference> = { light: 'dark', dark: 'system', system: 'light' };
const ICON: Record<ThemePreference, LucideIcon> = { light: Sun, dark: Moon, system: Monitor };

/** Single-button variant for tight spots (60px rail, phone header): cycles 明亮 → 暗夜 → 跟随系统. */
export function ThemeCycleButton({ className }: { className?: string }) {
  const { preference, resolvedTheme, setPreference } = useTheme();
  const Icon = ICON[preference];
  const current = optionTitle(preference, resolvedTheme);
  const next = THEME_LABEL[CYCLE[preference]];
  return (
    <button
      type="button"
      onClick={() => setPreference(CYCLE[preference])}
      aria-label={`主题模式：${current}，点击切换为${next}`}
      title={`主题：${current} · 点击切换为${next}`}
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors duration-150 hover:bg-rail-hover hover:text-ink',
        className
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
}
