/**
 * Typed client-side API error carrying the contract `ApiErrorCode` (or `HTTP_ERROR` /
 * `NETWORK_ERROR` for transport failures) plus HTTP status and optional details
 * (e.g. Zod issues on `VALIDATION_ERROR`).
 */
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

/** Human-readable message for any thrown value, preferring contract error messages. */
export function describeError(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return '发生未知错误';
}
