import { REQUIREMENT_STATUS_META } from '@fde/shared';

export function App() {
  const statuses = Object.values(REQUIREMENT_STATUS_META).map((s) => s.label);

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-900">
      <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight">
          FDE Release Hub
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Contract baseline initialized. Lifecycle stages: {statuses.join(' → ')}
        </p>
      </div>
    </main>
  );
}

export default App;
