import { lazy, Suspense } from 'react';
import type { ReleaseSummary } from '@fde/shared';

const loadRollbackDialog = () => import('./rollback-dialog');
const RollbackDialog = lazy(() => loadRollbackDialog().then((m) => ({ default: m.RollbackDialog })));

/** Warm the dialog chunk when the pointer or focus reaches a 回滚 trigger. */
export const preloadRollbackDialog = () => void loadRollbackDialog();

/** Code-split 紧急版本回滚 dialog: its chunk loads only when a rollback is actually requested. */
export function LazyRollbackDialog({ release, onClose }: { release: ReleaseSummary | null; onClose: () => void }) {
  if (!release) return null;
  return (
    <Suspense fallback={null}>
      <RollbackDialog release={release} onClose={onClose} />
    </Suspense>
  );
}
