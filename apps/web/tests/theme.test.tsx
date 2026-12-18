import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { DEMO_NOTIFICATIONS } from '@fde/shared';
import { FeishuCard } from '../src/components/domain/feishu-card';
import { ThemeCycleButton, ThemeSwitcher } from '../src/components/ui/theme-switcher';
import { ThemeProvider, THEME_STORAGE_KEY } from '../src/state/theme';
import { renderWorkspace } from './helpers';

/** Controllable `prefers-color-scheme: dark` media query (jsdom ships no matchMedia). */
function installMatchMedia(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mql = {
    get matches() {
      return dark;
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: (event: MediaQueryListEvent) => void) => listeners.delete(cb),
    addListener: (cb: (event: MediaQueryListEvent) => void) => listeners.add(cb),
    removeListener: (cb: (event: MediaQueryListEvent) => void) => listeners.delete(cb),
    dispatchEvent: () => true,
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => (query.includes('prefers-color-scheme: dark') ? mql : { ...mql, matches: false }))
  );
  return {
    setSystemDark(next: boolean) {
      dark = next;
      act(() => listeners.forEach((cb) => cb({ matches: next } as MediaQueryListEvent)));
    },
    listenerCount: () => listeners.size,
  };
}

const html = () => document.documentElement;

function expectPainted(theme: 'light' | 'dark') {
  expect(html().classList.contains('dark')).toBe(theme === 'dark');
  expect(html().getAttribute('data-theme')).toBe(theme);
  expect(html().style.colorScheme).toBe(theme);
}

function renderSwitcher() {
  return render(
    <ThemeProvider>
      <ThemeSwitcher />
    </ThemeProvider>
  );
}

beforeEach(() => {
  html().classList.remove('dark');
  html().removeAttribute('data-theme');
  html().style.colorScheme = '';
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('三模式主题 ThemeProvider + 切换器', () => {
  it('defaults to 跟随系统 and resolves the OS appearance', () => {
    installMatchMedia(true);
    renderSwitcher();
    const group = screen.getByRole('radiogroup', { name: '主题模式' });
    const system = within(group).getByRole('radio', { name: '跟随系统' });
    expect(system).toHaveAttribute('aria-checked', 'true');
    expect(system).toHaveAttribute('title', '跟随系统（当前：暗夜）');
    expectPainted('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('switches 明亮 / 暗夜 explicitly and persists the choice', () => {
    installMatchMedia(false);
    renderSwitcher();
    fireEvent.click(screen.getByRole('radio', { name: '暗夜' }));
    expectPainted('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(screen.getByRole('radio', { name: '暗夜' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('radio', { name: '明亮' }));
    expectPainted('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('restores the persisted preference on the next visit', () => {
    installMatchMedia(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    renderSwitcher();
    expect(screen.getByRole('radio', { name: '暗夜' })).toHaveAttribute('aria-checked', 'true');
    expectPainted('dark');
  });

  it('follows live OS changes only while 跟随系统 is selected', () => {
    const os = installMatchMedia(false);
    renderSwitcher();
    expectPainted('light');

    os.setSystemDark(true);
    expectPainted('dark');
    expect(screen.getByRole('radio', { name: '跟随系统' })).toHaveAttribute('title', '跟随系统（当前：暗夜）');
    os.setSystemDark(false);
    expectPainted('light');

    fireEvent.click(screen.getByRole('radio', { name: '明亮' }));
    expect(os.listenerCount()).toBe(0);
    os.setSystemDark(true);
    expectPainted('light');

    fireEvent.click(screen.getByRole('radio', { name: '跟随系统' }));
    expectPainted('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
  });

  it('supports roving tabindex and arrow-key selection', () => {
    installMatchMedia(false);
    renderSwitcher();
    const light = screen.getByRole('radio', { name: '明亮' });
    const system = screen.getByRole('radio', { name: '跟随系统' });
    expect(system).toHaveAttribute('tabindex', '0');
    expect(light).toHaveAttribute('tabindex', '-1');

    fireEvent.keyDown(system, { key: 'ArrowRight' });
    expect(light).toHaveAttribute('aria-checked', 'true');
    expect(light).toHaveFocus();
    fireEvent.keyDown(light, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: '暗夜' })).toHaveAttribute('aria-checked', 'true');
    expectPainted('dark');
    fireEvent.keyDown(screen.getByRole('radio', { name: '暗夜' }), { key: 'End' });
    expect(system).toHaveAttribute('aria-checked', 'true');
  });

  it('cycles 明亮 → 暗夜 → 跟随系统 from the compact rail button', () => {
    installMatchMedia(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    render(
      <ThemeProvider>
        <ThemeCycleButton />
      </ThemeProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /主题模式：明亮/ }));
    expectPainted('dark');
    fireEvent.click(screen.getByRole('button', { name: /主题模式：暗夜/ }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
    expect(screen.getByRole('button', { name: /主题模式：跟随系统（当前：明亮）/ })).toBeInTheDocument();
  });
});

describe('zero-FOUC pre-paint script (index.html)', () => {
  const source = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
  const script = source.match(/<script>([\s\S]*?)<\/script>/)?.[1];

  it('applies the stored or system theme before React mounts', () => {
    expect(script).toBeTruthy();
    installMatchMedia(true);
    new Function(script!)();
    expectPainted('dark');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    new Function(script!)();
    expectPainted('light');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'bogus');
    new Function(script!)();
    expectPainted('dark');
  });
});

describe('theme-aware components', () => {
  it('renders Feishu card heads with the Obsidian template tint in 暗夜', () => {
    installMatchMedia(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const record = DEMO_NOTIFICATIONS[0]!; // green template
    render(
      <ThemeProvider>
        <FeishuCard record={record} />
      </ThemeProvider>
    );
    const heading = screen.getByRole('heading', { name: record.card.headerTitle });
    expect(heading).toHaveStyle({ color: '#85EA8E' });
    expect(heading.parentElement).toHaveStyle({ backgroundColor: '#153020' });
    expect(screen.getByRole('article', { name: record.card.headerTitle }).className).toContain('bg-elevated');
  });

  it('shows the 主题模式 switcher in the workspace header and flips the whole app', async () => {
    installMatchMedia(false);
    await renderWorkspace();
    const group = screen.getByRole('radiogroup', { name: '主题模式' });
    expect(screen.getByRole('radiogroup', { name: '侧栏主题切换' })).toBeInTheDocument();
    fireEvent.click(within(group).getByRole('radio', { name: '暗夜' }));
    expectPainted('dark');
    // P0 priority tag stays legible on the near-white Obsidian ink.
    const p0 = screen.getAllByText('P0')[0]!;
    expect(p0.className).toContain('text-surface');
  });
});
