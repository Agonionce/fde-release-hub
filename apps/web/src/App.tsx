import { lazy, Suspense } from 'react';
import { Skeleton } from './components/ui/feedback';
import { ReleaseDrawer } from './features/releases/release-drawer';
import { ReleasesView } from './features/releases/releases-view';
import { RequirementDrawer } from './features/requirements/requirement-drawer';
import { RequirementsView } from './features/requirements/requirements-view';
import { PlaybookRunnerProvider } from './features/sandbox/playbook-runner-context';
import { Sidebar } from './features/shell/sidebar';
import { ToastViewport } from './features/shell/toast-viewport';
import { ThemeProvider } from './state/theme';
import { WorkspaceProvider, useWorkspace } from './state/workspace';

// Secondary surfaces load on demand; the requirements board (first paint) stays in the entry chunk.
const SandboxView = lazy(() => import('./features/sandbox/sandbox-view').then((m) => ({ default: m.SandboxView })));
const SimulatorPanel = lazy(() =>
  import('./features/sandbox/simulator-panel').then((m) => ({ default: m.SimulatorPanel }))
);

function ViewFallback() {
  return (
    <div className="flex h-full min-h-0 flex-col" aria-busy="true" aria-label="正在加载视图">
      <div className="flex h-12 shrink-0 items-center border-b border-line bg-surface px-4">
        <Skeleton className="h-4 w-40" />
      </div>
      <div className="grid flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Skeleton className="h-full min-h-[320px] rounded-xl" />
        <Skeleton className="hidden h-full rounded-xl lg:block" />
      </div>
    </div>
  );
}

function DockFallback() {
  return (
    <div
      role="status"
      aria-label="正在加载模拟器"
      className="fixed inset-y-0 right-0 z-30 flex w-full max-w-[400px] flex-col gap-3 border-l border-line bg-canvas p-3 lg:static lg:z-auto lg:w-[340px] lg:shrink-0 xl:w-[380px]"
    >
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

function Workspace() {
  const ws = useWorkspace();
  return (
    <div className="flex h-screen min-h-0 overflow-hidden bg-canvas text-ink">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        {ws.view === 'requirements' ? <RequirementsView /> : null}
        {ws.view === 'releases' ? <ReleasesView /> : null}
        {ws.view === 'sandbox' ? (
          <Suspense fallback={<ViewFallback />}>
            <SandboxView />
          </Suspense>
        ) : null}
      </main>
      {ws.view !== 'sandbox' && ws.simulatorOpen ? (
        <Suspense fallback={<DockFallback />}>
          <SimulatorPanel />
        </Suspense>
      ) : null}
      <RequirementDrawer />
      <ReleaseDrawer />
      <ToastViewport />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <WorkspaceProvider>
        <PlaybookRunnerProvider>
          <Workspace />
        </PlaybookRunnerProvider>
      </WorkspaceProvider>
    </ThemeProvider>
  );
}

export default App;
