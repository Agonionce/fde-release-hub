import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DemoPlaybook, PlaybookStep, RequirementSummary, WebhookIngestResult } from '@fde/shared';
import { apiClient } from '../../lib/api-client';
import { describeError } from '../../lib/api-error';
import { useResource, type Resource } from '../../lib/use-resource';
import { useWorkspace } from '../../state/workspace';

export type StepStatus = 'idle' | 'running' | 'success' | 'error';

export interface StepRun {
  status: StepStatus;
  summary?: string;
  affected?: RequirementSummary[];
  releaseVersion?: string | null;
  notificationCount?: number;
  error?: string;
  finishedAt?: string;
}

interface RunnerValue {
  playbooks: Resource<DemoPlaybook[]>;
  selectedId: string | null;
  select: (id: string) => void;
  runs: Record<string, Record<number, StepRun>>;
  nextStep: (playbook: DemoPlaybook) => PlaybookStep | undefined;
  runStep: (playbook: DemoPlaybook, step: PlaybookStep) => Promise<boolean>;
  runAll: (playbook: DemoPlaybook) => Promise<void>;
  autoRunning: string | null;
  stopAuto: () => void;
  resetProgress: (playbookId: string) => void;
  resetDemo: () => Promise<void>;
  resetting: boolean;
}

const RunnerContext = createContext<RunnerValue | null>(null);

const AUTO_STEP_DELAY_MS = 1100;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Playbook progress lives above both the sandbox view and the docked simulator drawer, so a PM can
 * start a playbook in one place and keep stepping through it from the other.
 */
export function PlaybookRunnerProvider({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  const playbooks = useResource(() => apiClient.listPlaybooks(), [], 'playbooks');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [runs, setRuns] = useState<Record<string, Record<number, StepRun>>>({});
  const runsRef = useRef(runs);
  runsRef.current = runs;
  const [autoRunning, setAutoRunning] = useState<string | null>(null);
  const stopRef = useRef(false);
  const [resetting, setResetting] = useState(false);

  const effectiveSelected = selectedId ?? playbooks.data?.find((p) => p.businessId === ws.activeBusinessId)?.id ?? playbooks.data?.[0]?.id ?? null;

  const setStep = (playbookId: string, stepNumber: number, run: StepRun) =>
    setRuns((prev) => ({ ...prev, [playbookId]: { ...prev[playbookId], [stepNumber]: run } }));

  const nextStep = useCallback(
    (playbook: DemoPlaybook) => playbook.steps.find((s) => runsRef.current[playbook.id]?.[s.stepNumber]?.status !== 'success'),
    []
  );

  const runStep = useCallback(
    async (playbook: DemoPlaybook, step: PlaybookStep) => {
      if (ws.activeBusinessId !== playbook.businessId) ws.selectBusiness(playbook.businessId);
      setStep(playbook.id, step.stepNumber, { status: 'running' });
      try {
        if (step.action.kind === 'WEBHOOK') {
          const result: WebhookIngestResult = await apiClient.ingestNormalizedWebhook(step.action.event);
          setStep(playbook.id, step.stepNumber, {
            status: 'success',
            summary: result.summary,
            affected: result.affectedRequirements,
            releaseVersion: result.affectedRelease?.version ?? null,
            notificationCount: result.notificationsSent.length,
            finishedAt: new Date().toISOString(),
          });
          ws.announce({
            title: `步骤 ${step.stepNumber} · ${step.title}`,
            description: result.summary,
            affectedRequirements: result.affectedRequirements,
            notificationsSent: result.notificationsSent,
          });
        } else {
          const { repoId, reason } = step.action;
          const published = await apiClient.listReleases(playbook.businessId, { repoId, status: 'PUBLISHED' });
          const latest = [...published].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))[0];
          if (!latest) throw new Error('该仓库当前没有可回滚的「已发布」版本，请先重置演示环境');
          const result = await apiClient.rollbackRelease(latest.id, { reason, operator: 'Playbook Runner' });
          const summary = `${latest.repoName} ${latest.version} 已回滚至 ${result.activeTargetVersion ?? '—'}，影响 ${result.affectedRequirements.length} 个需求`;
          setStep(playbook.id, step.stepNumber, {
            status: 'success',
            summary,
            affected: result.affectedRequirements,
            releaseVersion: latest.version,
            notificationCount: result.notificationsSent.length,
            finishedAt: new Date().toISOString(),
          });
          ws.announce({
            title: `步骤 ${step.stepNumber} · ${step.title}`,
            description: summary,
            affectedRequirements: result.affectedRequirements,
            notificationsSent: result.notificationsSent,
          });
        }
        return true;
      } catch (error) {
        const message = describeError(error);
        setStep(playbook.id, step.stepNumber, { status: 'error', error: message, finishedAt: new Date().toISOString() });
        ws.pushToast({ kind: 'error', title: `步骤 ${step.stepNumber} 执行失败`, description: message });
        return false;
      }
    },
    [ws]
  );

  const runAll = useCallback(
    async (playbook: DemoPlaybook) => {
      stopRef.current = false;
      setAutoRunning(playbook.id);
      try {
        let step = nextStep(playbook);
        while (step && !stopRef.current) {
          const ok = await runStep(playbook, step);
          if (!ok) break;
          step = playbook.steps.find((s) => s.stepNumber > step!.stepNumber);
          if (step && !stopRef.current) await sleep(AUTO_STEP_DELAY_MS);
        }
      } finally {
        setAutoRunning(null);
      }
    },
    [nextStep, runStep]
  );

  const stopAuto = useCallback(() => {
    stopRef.current = true;
  }, []);

  const resetProgress = useCallback((playbookId: string) => {
    setRuns((prev) => {
      const next = { ...prev };
      delete next[playbookId];
      return next;
    });
  }, []);

  const resetDemo = useCallback(async () => {
    setResetting(true);
    try {
      const result = await apiClient.resetDemoData();
      setRuns({});
      if (
        result.businesses[0] &&
        (!ws.activeBusinessId || !result.businesses.some((b) => b.id === ws.activeBusinessId))
      ) {
        ws.selectBusiness(result.businesses[0].id);
      }
      ws.announce({
        title: '演示环境已重置',
        description: `已恢复 ${result.businesses.length} 条业务线的初始需求、版本与通知`,
      });
    } catch (error) {
      ws.pushToast({ kind: 'error', title: '重置失败', description: describeError(error) });
    } finally {
      setResetting(false);
    }
  }, [ws]);

  const value = useMemo<RunnerValue>(
    () => ({
      playbooks,
      selectedId: effectiveSelected,
      select: setSelectedId,
      runs,
      nextStep,
      runStep,
      runAll,
      autoRunning,
      stopAuto,
      resetProgress,
      resetDemo,
      resetting,
    }),
    [playbooks, effectiveSelected, runs, nextStep, runStep, runAll, autoRunning, stopAuto, resetProgress, resetDemo, resetting]
  );

  return <RunnerContext.Provider value={value}>{children}</RunnerContext.Provider>;
}

export function usePlaybookRunner(): RunnerValue {
  const ctx = useContext(RunnerContext);
  if (!ctx) throw new Error('usePlaybookRunner must be used inside <PlaybookRunnerProvider>');
  return ctx;
}
