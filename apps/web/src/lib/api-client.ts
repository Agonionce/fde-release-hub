import type {
  ApiResponse,
  BusinessDetail,
  BusinessSummary,
  CreateBusinessRequest,
  CreateRepositoryInput,
  CreateRequirementRequest,
  DemoPlaybook,
  GitEventTimelineItem,
  GitLabRawWebhook,
  GitWebhookEvent,
  HealthResponseData,
  IMNotificationRecord,
  ListReleasesQuery,
  ListRequirementsQuery,
  ReleaseDetail,
  ReleaseSummary,
  Repository,
  RequirementDetail,
  RequirementSummary,
  RollbackReleaseRequest,
  RollbackReleaseResult,
  UpdateBusinessRequest,
  WebhookIngestResult,
} from '@fde/shared';
import { ApiClientError } from './api-error';
import type { MockReleaseHubEngine } from './mock/engine';

export { ApiClientError } from './api-error';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api';

/**
 * Mock mode is resolved per call (not at module load) so tests can toggle it with `vi.stubEnv`.
 */
export function isMockMode(): boolean {
  return (import.meta.env.VITE_API_MOCK as string | undefined) === 'true';
}

function mockLatencyMs(): number {
  const raw = import.meta.env.VITE_API_MOCK_LATENCY as string | undefined;
  const parsed = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 240;
}

/**
 * Runs an operation against the in-memory engine with realistic latency, so loading skeletons and
 * pending button states behave exactly as they will against the real backend.
 */
let enginePromise: Promise<MockReleaseHubEngine> | null = null;

/** The engine (and its fixtures) is code-split so real-backend builds never execute it. */
function loadEngine(): Promise<MockReleaseHubEngine> {
  enginePromise ??= import('./mock/engine').then((m) => m.mockEngine);
  return enginePromise;
}

function mock<T>(operation: (engine: MockReleaseHubEngine) => T): Promise<T> {
  return loadEngine().then(
    (engine) =>
      new Promise<T>((resolve, reject) => {
        const settle = () => {
          try {
            resolve(operation(engine));
          } catch (error) {
            reject(error);
          }
        };
        const latency = mockLatencyMs();
        if (latency === 0) {
          queueMicrotask(settle);
        } else {
          setTimeout(settle, latency);
        }
      })
  );
}

function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '' && val !== false) {
      search.set(key, String(val));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch (error) {
    throw new ApiClientError(
      'NETWORK_ERROR',
      `无法连接后端服务（${API_BASE}）。请确认 @fde/server 已启动，或使用 VITE_API_MOCK=true 运行前端`,
      0,
      error
    );
  }

  let body: ApiResponse<T>;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch (error) {
    throw new ApiClientError(
      'HTTP_ERROR',
      `后端返回了非 JSON 响应（HTTP ${response.status}）`,
      response.status,
      error
    );
  }

  if (!response.ok || !body.success) {
    if (!body.success) {
      throw new ApiClientError(
        body.error.code,
        body.error.message,
        response.status,
        body.error.details
      );
    }
    throw new ApiClientError('HTTP_ERROR', `HTTP ${response.status}`, response.status);
  }

  return body.data;
}

/**
 * Unified Typed API Client for `@fde/web`.
 * All components must consume backend endpoints exclusively via `apiClient`.
 * When `VITE_API_MOCK=true`, every endpoint (queries AND mutations) is served by the in-memory
 * contract engine in `./mock/engine.ts`, seeded from the `@fde/shared` DEMO fixtures.
 */
export const apiClient = {
  health(): Promise<HealthResponseData> {
    if (isMockMode()) {
      return mock(() => ({
        status: 'ok' as const,
        service: '@fde/web-mock-engine',
        timestamp: new Date().toISOString(),
      }));
    }
    return requestJson<HealthResponseData>('/health');
  },

  listBusinesses(): Promise<BusinessSummary[]> {
    if (isMockMode()) return mock((engine) => engine.listBusinesses());
    return requestJson<BusinessSummary[]>('/businesses');
  },

  getBusiness(businessId: string): Promise<BusinessDetail> {
    if (isMockMode()) return mock((engine) => engine.getBusiness(businessId));
    return requestJson<BusinessDetail>(`/businesses/${encodeURIComponent(businessId)}`);
  },

  createBusiness(input: CreateBusinessRequest): Promise<BusinessDetail> {
    if (isMockMode()) return mock((engine) => engine.createBusiness(input));
    return requestJson<BusinessDetail>('/businesses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateBusiness(businessId: string, input: UpdateBusinessRequest): Promise<BusinessDetail> {
    if (isMockMode()) return mock((engine) => engine.updateBusiness(businessId, input));
    return requestJson<BusinessDetail>(`/businesses/${encodeURIComponent(businessId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  addRepository(businessId: string, input: CreateRepositoryInput): Promise<Repository> {
    if (isMockMode()) return mock((engine) => engine.addRepository(businessId, input));
    return requestJson<Repository>(`/businesses/${encodeURIComponent(businessId)}/repositories`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  listRequirements(businessId: string, query?: ListRequirementsQuery): Promise<RequirementSummary[]> {
    if (isMockMode()) return mock((engine) => engine.listRequirements(businessId, query));
    return requestJson<RequirementSummary[]>(
      `/businesses/${encodeURIComponent(businessId)}/requirements${buildQueryString(query as Record<string, unknown>)}`
    );
  },

  createRequirement(businessId: string, input: CreateRequirementRequest): Promise<RequirementDetail> {
    if (isMockMode()) return mock((engine) => engine.createRequirement(businessId, input));
    return requestJson<RequirementDetail>(`/businesses/${encodeURIComponent(businessId)}/requirements`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getRequirement(requirementId: string): Promise<RequirementDetail> {
    if (isMockMode()) return mock((engine) => engine.getRequirement(requirementId));
    return requestJson<RequirementDetail>(`/requirements/${encodeURIComponent(requirementId)}`);
  },

  listReleases(businessId: string, query?: ListReleasesQuery): Promise<ReleaseSummary[]> {
    if (isMockMode()) return mock((engine) => engine.listReleases(businessId, query));
    return requestJson<ReleaseSummary[]>(
      `/businesses/${encodeURIComponent(businessId)}/releases${buildQueryString(query as Record<string, unknown>)}`
    );
  },

  getRelease(releaseId: string): Promise<ReleaseDetail> {
    if (isMockMode()) return mock((engine) => engine.getRelease(releaseId));
    return requestJson<ReleaseDetail>(`/releases/${encodeURIComponent(releaseId)}`);
  },

  rollbackRelease(releaseId: string, input: RollbackReleaseRequest): Promise<RollbackReleaseResult> {
    if (isMockMode()) return mock((engine) => engine.rollbackRelease(releaseId, input));
    return requestJson<RollbackReleaseResult>(`/releases/${encodeURIComponent(releaseId)}/rollback`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  ingestNormalizedWebhook(event: GitWebhookEvent): Promise<WebhookIngestResult> {
    if (isMockMode()) return mock((engine) => engine.ingestNormalizedWebhook(event));
    return requestJson<WebhookIngestResult>('/webhooks/git', {
      method: 'POST',
      body: JSON.stringify(event),
    });
  },

  ingestGitLabWebhook(repoId: string, payload: GitLabRawWebhook): Promise<WebhookIngestResult> {
    if (isMockMode()) return mock((engine) => engine.ingestGitLabWebhook(repoId, payload));
    return requestJson<WebhookIngestResult>(`/webhooks/gitlab/${encodeURIComponent(repoId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listWebhookEvents(businessId: string): Promise<GitEventTimelineItem[]> {
    if (isMockMode()) return mock((engine) => engine.listWebhookEvents(businessId));
    return requestJson<GitEventTimelineItem[]>(`/businesses/${encodeURIComponent(businessId)}/webhook-events`);
  },

  listNotifications(businessId: string): Promise<IMNotificationRecord[]> {
    if (isMockMode()) return mock((engine) => engine.listNotifications(businessId));
    return requestJson<IMNotificationRecord[]>(`/businesses/${encodeURIComponent(businessId)}/notifications`);
  },

  listPlaybooks(): Promise<DemoPlaybook[]> {
    if (isMockMode()) return mock((engine) => engine.listPlaybooks());
    return requestJson<DemoPlaybook[]>('/simulator/playbooks');
  },

  resetDemoData(): Promise<{ resetAt: string; businesses: BusinessSummary[] }> {
    if (isMockMode()) return mock((engine) => engine.reset());
    return requestJson<{ resetAt: string; businesses: BusinessSummary[] }>('/simulator/reset', {
      method: 'POST',
    });
  },
};

export type ApiClient = typeof apiClient;
