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
import {
  DEMO_BUSINESSES,
  DEMO_NOTIFICATIONS,
  DEMO_PLAYBOOKS,
  DEMO_RELEASES,
  DEMO_REQUIREMENTS,
  DEMO_WEBHOOK_TIMELINE,
} from '@fde/shared';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api';
const USE_MOCK = (import.meta.env.VITE_API_MOCK as string | undefined) === 'true';

function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      search.set(key, String(val));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  const body = (await response.json()) as ApiResponse<T>;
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
 * When `VITE_API_MOCK=true` (isolated frontend worktree smoke mode), read queries fall back cleanly to `@fde/shared` fixtures.
 */
export const apiClient = {
  health(): Promise<HealthResponseData> {
    if (USE_MOCK) {
      return Promise.resolve({
        status: 'ok',
        service: '@fde/shared-mock',
        timestamp: new Date().toISOString(),
      });
    }
    return requestJson<HealthResponseData>('/health');
  },

  listBusinesses(): Promise<BusinessSummary[]> {
    if (USE_MOCK) {
      return Promise.resolve(
        DEMO_BUSINESSES.map(({ repositories: _repos, ...summary }) => summary)
      );
    }
    return requestJson<BusinessSummary[]>('/businesses');
  },

  getBusiness(businessId: string): Promise<BusinessDetail> {
    if (USE_MOCK) {
      const found = DEMO_BUSINESSES.find((b) => b.id === businessId) ?? DEMO_BUSINESSES[0]!;
      return Promise.resolve(found);
    }
    return requestJson<BusinessDetail>(`/businesses/${encodeURIComponent(businessId)}`);
  },

  createBusiness(input: CreateBusinessRequest): Promise<BusinessDetail> {
    return requestJson<BusinessDetail>('/businesses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateBusiness(
    businessId: string,
    input: UpdateBusinessRequest
  ): Promise<BusinessDetail> {
    return requestJson<BusinessDetail>(`/businesses/${encodeURIComponent(businessId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  addRepository(
    businessId: string,
    input: CreateRepositoryInput
  ): Promise<Repository> {
    return requestJson<Repository>(
      `/businesses/${encodeURIComponent(businessId)}/repositories`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  listRequirements(
    businessId: string,
    query?: ListRequirementsQuery
  ): Promise<RequirementSummary[]> {
    if (USE_MOCK) {
      return Promise.resolve(
        DEMO_REQUIREMENTS.filter((r) => r.businessId === businessId)
      );
    }
    return requestJson<RequirementSummary[]>(
      `/businesses/${encodeURIComponent(businessId)}/requirements${buildQueryString(query as Record<string, unknown>)}`
    );
  },

  createRequirement(
    businessId: string,
    input: CreateRequirementRequest
  ): Promise<RequirementDetail> {
    return requestJson<RequirementDetail>(
      `/businesses/${encodeURIComponent(businessId)}/requirements`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  getRequirement(requirementId: string): Promise<RequirementDetail> {
    if (USE_MOCK) {
      const found =
        DEMO_REQUIREMENTS.find((r) => r.id === requirementId) ?? DEMO_REQUIREMENTS[0]!;
      return Promise.resolve(found);
    }
    return requestJson<RequirementDetail>(
      `/requirements/${encodeURIComponent(requirementId)}`
    );
  },

  listReleases(
    businessId: string,
    query?: ListReleasesQuery
  ): Promise<ReleaseSummary[]> {
    if (USE_MOCK) {
      return Promise.resolve(DEMO_RELEASES.filter((r) => r.businessId === businessId));
    }
    return requestJson<ReleaseSummary[]>(
      `/businesses/${encodeURIComponent(businessId)}/releases${buildQueryString(query as Record<string, unknown>)}`
    );
  },

  getRelease(releaseId: string): Promise<ReleaseDetail> {
    if (USE_MOCK) {
      const found = DEMO_RELEASES.find((r) => r.id === releaseId) ?? DEMO_RELEASES[0]!;
      return Promise.resolve(found);
    }
    return requestJson<ReleaseDetail>(`/releases/${encodeURIComponent(releaseId)}`);
  },

  rollbackRelease(
    releaseId: string,
    input: RollbackReleaseRequest
  ): Promise<RollbackReleaseResult> {
    return requestJson<RollbackReleaseResult>(
      `/releases/${encodeURIComponent(releaseId)}/rollback`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  ingestNormalizedWebhook(event: GitWebhookEvent): Promise<WebhookIngestResult> {
    return requestJson<WebhookIngestResult>('/webhooks/git', {
      method: 'POST',
      body: JSON.stringify(event),
    });
  },

  ingestGitLabWebhook(
    repoId: string,
    payload: GitLabRawWebhook
  ): Promise<WebhookIngestResult> {
    return requestJson<WebhookIngestResult>(
      `/webhooks/gitlab/${encodeURIComponent(repoId)}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  listWebhookEvents(businessId: string): Promise<GitEventTimelineItem[]> {
    if (USE_MOCK) {
      return Promise.resolve(
        DEMO_WEBHOOK_TIMELINE.filter((e) => e.businessId === businessId)
      );
    }
    return requestJson<GitEventTimelineItem[]>(
      `/businesses/${encodeURIComponent(businessId)}/webhook-events`
    );
  },

  listNotifications(businessId: string): Promise<IMNotificationRecord[]> {
    if (USE_MOCK) {
      return Promise.resolve(
        DEMO_NOTIFICATIONS.filter((n) => n.businessId === businessId)
      );
    }
    return requestJson<IMNotificationRecord[]>(
      `/businesses/${encodeURIComponent(businessId)}/notifications`
    );
  },

  listPlaybooks(): Promise<DemoPlaybook[]> {
    if (USE_MOCK) {
      return Promise.resolve(DEMO_PLAYBOOKS);
    }
    return requestJson<DemoPlaybook[]>('/simulator/playbooks');
  },

  resetDemoData(): Promise<{ resetAt: string; businesses: BusinessSummary[] }> {
    return requestJson<{ resetAt: string; businesses: BusinessSummary[] }>(
      '/simulator/reset',
      { method: 'POST' }
    );
  },
};
