import { ReleaseDrawer } from './features/releases/release-drawer';
import { ReleasesView } from './features/releases/releases-view';
import { RequirementDrawer } from './features/requirements/requirement-drawer';
import { RequirementsView } from './features/requirements/requirements-view';
import { PlaybookRunnerProvider } from './features/sandbox/playbook-runner-context';
import { SandboxView } from './features/sandbox/sandbox-view';
import { SimulatorPanel } from './features/sandbox/simulator-panel';
import { Sidebar } from './features/shell/sidebar';
import { ToastViewport } from './features/shell/toast-viewport';
import { WorkspaceProvider, useWorkspace } from './state/workspace';

function Workspace() {
  const ws = useWorkspace();
  return (
    <div className="flex h-screen min-h-0 overflow-hidden bg-canvas text-ink">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        {ws.view === 'requirements' ? <RequirementsView /> : null}
        {ws.view === 'releases' ? <ReleasesView /> : null}
        {ws.view === 'sandbox' ? <SandboxView /> : null}
      </main>
      {ws.view !== 'sandbox' ? <SimulatorPanel /> : null}
      <RequirementDrawer />
      <ReleaseDrawer />
      <ToastViewport />
    </div>
  );
}

export function App() {
  return (
    <WorkspaceProvider>
      <PlaybookRunnerProvider>
        <Workspace />
      </PlaybookRunnerProvider>
    </WorkspaceProvider>
  );
}

export default App;
