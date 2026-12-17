import { render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { App } from '../src/App';
import { mockEngine } from '../src/lib/mock/engine';

/**
 * Boots the full workspace against the in-memory contract engine (`VITE_API_MOCK=true`) with zero
 * latency and a freshly seeded dataset, so UI tests exercise real apiClient → engine round-trips.
 */
export async function renderWorkspace() {
  vi.stubEnv('VITE_API_MOCK', 'true');
  vi.stubEnv('VITE_API_MOCK_LATENCY', '0');
  mockEngine.reset();
  const utils = render(<App />);
  await screen.findByRole('button', { name: /PAY-102/ });
  return utils;
}

export function sidebarNav() {
  return screen.getByRole('navigation', { name: '工作台视图' });
}

export function column(label: string) {
  const sections = screen.getAllByRole('listitem').filter((el) => el.tagName === 'SECTION');
  const found = sections.find((el) => el.getAttribute('aria-label')?.startsWith(label));
  if (!found) throw new Error(`column ${label} not found`);
  return within(found);
}
