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
