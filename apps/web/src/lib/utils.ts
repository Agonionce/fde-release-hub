import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { REQUIREMENT_STATUS_META, type RequirementStatus } from '@fde/shared';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function getStatusLabel(status: RequirementStatus): string {
  return REQUIREMENT_STATUS_META[status].label;
}

/**
 * Compact relative time for dense lists ("刚刚", "12 分钟前", "3 小时前", "2 天前"),
 * falling back to `formatDateTime` beyond a week.
 */
export function formatRelativeTime(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffSec = Math.round((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 45) return '刚刚';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.round(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const diffDay = Math.round(diffHour / 24);
  if (diffDay < 7) return `${diffDay} 天前`;
  return formatDateTime(iso);
}

/** First 8 chars of a commit SHA for display. */
export function shortSha(sha: string | null | undefined): string {
  if (!sha) return '—';
  return sha.slice(0, 8);
}

/** Stable 0..n-1 bucket for an arbitrary string (used for deterministic avatar tints). */
export function hashBucket(value: string, buckets: number): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash % buckets;
}

/** Today's trunk tag in the default `build-YYMMDD.N` convention. */
export function suggestTrunkTag(sequence = 1, date: Date = new Date()): string {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `build-${yy}${mm}${dd}.${sequence}`;
}

/** Next semantic version after `current` ("v1.1.0" → "v1.2.0" for minor, "v1.1.1" for patch). */
export function bumpVersion(current: string | null | undefined, part: 'minor' | 'patch' = 'minor'): string {
  const match = current?.match(/^(v?)(\d+)\.(\d+)\.(\d+)/);
  if (!match) return part === 'minor' ? 'v1.0.0' : 'v1.0.1';
  const [, prefix = 'v', major, minor, patch] = match;
  if (part === 'patch') return `${prefix}${major}.${minor}.${Number(patch) + 1}`;
  return `${prefix}${major}.${Number(minor) + 1}.0`;
}
