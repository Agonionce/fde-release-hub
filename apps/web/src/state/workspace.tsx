import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { BusinessDetail, IMNotificationRecord, RequirementSummary } from '@fde/shared';
import { apiClient, isMockMode } from '../lib/api-client';
import { useResource } from '../lib/use-resource';

export type WorkspaceView = 'requirements' | 'releases' | 'sandbox';

export type ToastItem =
  | { id: string; kind: 'success' | 'error' | 'info'; title: string; description?: string }
  | { id: string; kind: 'feishu'; record: IMNotificationRecord };

export type ToastInput =
  | { kind: 'success' | 'error' | 'info'; title: string; description?: string }
  | { kind: 'feishu'; record: IMNotificationRecord };

export interface MutationOutcome {
  title: string;
  description?: string;
  affectedRequirements?: RequirementSummary[];
  notificationsSent?: IMNotificationRecord[];
}

interface WorkspaceValue {
  apiMode: 'mock' | 'live';
  businesses: BusinessDetail[] | undefined;
  businessesLoading: boolean;
  businessesError: unknown;
  reloadBusinesses: () => void;
  activeBusinessId: string | null;
  activeBusiness: BusinessDetail | null;
  selectBusiness: (businessId: string) => void;

  /** Monotonic data revision; every query depends on it so one `refresh()` refetches the screen. */
  revision: number;
  refresh: () => void;

  view: WorkspaceView;
  setView: (view: WorkspaceView) => void;
  simulatorOpen: boolean;
  setSimulatorOpen: (open: boolean) => void;
  navOpen: boolean;
  setNavOpen: (open: boolean) => void;

  openRequirementId: string | null;
  openRequirement: (requirementId: string | null) => void;
  openReleaseId: string | null;
  openRelease: (releaseId: string | null) => void;

  flashes: ReadonlyMap<string, number>;
  flash: (ids: string[]) => void;

  toasts: ToastItem[];
  pushToast: (toast: ToastInput) => void;
  dismissToast: (id: string) => void;

  /** Shared post-mutation choreography: flash affected cards, pop Feishu cards, refetch. */
  announce: (outcome: MutationOutcome) => void;
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

const ACTIVE_BUSINESS_KEY = 'fde.activeBusinessId';
const TOAST_TTL: Record<ToastItem['kind'], number> = {
  success: 4200,
  info: 4200,
  error: 7000,
  feishu: 7000,
};

function readStoredBusinessId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_BUSINESS_KEY);
  } catch {
    return null;
  }
}

let toastSeq = 0;

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [revision, setRevision] = useState(0);
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(() => readStoredBusinessId());
  const [view, setView] = useState<WorkspaceView>('requirements');
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [openRequirementId, setOpenRequirementId] = useState<string | null>(null);
  const [openReleaseId, setOpenReleaseId] = useState<string | null>(null);
  const [flashes, setFlashes] = useState<ReadonlyMap<string, number>>(new Map());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const businessesResource = useResource(
    async () => {
      const summaries = await apiClient.listBusinesses();
      return Promise.all(summaries.map((s) => apiClient.getBusiness(s.id)));
    },
    [revision],
    'businesses'
  );
  const businesses = businessesResource.data;

  const activeIdRef = useRef(activeBusinessId);
  activeIdRef.current = activeBusinessId;

  // Fall back to the first business only when a freshly loaded list lacks the selection. Keyed on the
  // list (not the selection) so selecting a just-created business is not undone by the stale list.
  useEffect(() => {
    if (!businesses || businesses.length === 0) return;
    const current = activeIdRef.current;
    if (!current || !businesses.some((b) => b.id === current)) {
      setActiveBusinessId(businesses[0]!.id);
    }
  }, [businesses]);

  useEffect(() => {
    if (!activeBusinessId) return;
    try {
      window.localStorage.setItem(ACTIVE_BUSINESS_KEY, activeBusinessId);
    } catch {
      /* storage unavailable (private mode) — selection simply isn't persisted */
    }
  }, [activeBusinessId]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((t) => clearTimeout(t));
      pending.clear();
    };
  }, []);

  const refresh = useCallback(() => setRevision((r) => r + 1), []);

  const selectBusiness = useCallback((businessId: string) => {
    setActiveBusinessId(businessId);
    setOpenRequirementId(null);
    setOpenReleaseId(null);
    setNavOpen(false);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    (input: ToastInput) => {
      toastSeq += 1;
      const id = `toast_${toastSeq}`;
      const toast = { ...input, id } as ToastItem;
      setToasts((list) => [...list, toast].slice(-4));
      timers.current.set(
        id,
        setTimeout(() => dismissToast(id), TOAST_TTL[toast.kind])
      );
    },
    [dismissToast]
  );

  const flash = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const token = Date.now();
    setFlashes((prev) => {
      const next = new Map(prev);
      ids.forEach((id) => next.set(id, token));
      return next;
    });
    const timer = setTimeout(() => {
      setFlashes((prev) => {
        const next = new Map(prev);
        ids.forEach((id) => {
          if (next.get(id) === token) next.delete(id);
        });
        return next;
      });
    }, 2600);
    timers.current.set(`flash_${token}`, timer);
  }, []);

  const announce = useCallback(
    (outcome: MutationOutcome) => {
      pushToast({ kind: 'success', title: outcome.title, description: outcome.description });
      (outcome.notificationsSent ?? []).slice(0, 3).forEach((record) => pushToast({ kind: 'feishu', record }));
      flash((outcome.affectedRequirements ?? []).map((r) => r.id));
      refresh();
    },
    [flash, pushToast, refresh]
  );

  const activeBusiness = useMemo(
    () => businesses?.find((b) => b.id === activeBusinessId) ?? null,
    [businesses, activeBusinessId]
  );

  const value = useMemo<WorkspaceValue>(
    () => ({
      apiMode: isMockMode() ? 'mock' : 'live',
      businesses,
      businessesLoading: businessesResource.loading,
      businessesError: businessesResource.error,
      reloadBusinesses: businessesResource.reload,
      activeBusinessId,
      activeBusiness,
      selectBusiness,
      revision,
      refresh,
      view,
      setView,
      simulatorOpen,
      setSimulatorOpen,
      navOpen,
      setNavOpen,
      openRequirementId,
      openRequirement: setOpenRequirementId,
      openReleaseId,
      openRelease: setOpenReleaseId,
      flashes,
      flash,
      toasts,
      pushToast,
      dismissToast,
      announce,
    }),
    [
      businesses,
      businessesResource.loading,
      businessesResource.error,
      businessesResource.reload,
      activeBusinessId,
      activeBusiness,
      selectBusiness,
      revision,
      refresh,
      view,
      simulatorOpen,
      navOpen,
      openRequirementId,
      openReleaseId,
      flashes,
      flash,
      toasts,
      pushToast,
      dismissToast,
      announce,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside <WorkspaceProvider>');
  return ctx;
}
