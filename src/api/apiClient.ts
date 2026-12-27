import { generateRequestId } from './requestId';
import { ApiResponse } from './apiResponse';
import { ApiClientError, ApiNetworkError } from './apiErrors';
import { getRuntimeConfig } from '../config/runtimeConfig';
import { notifyAuthFailure, shouldTriggerAuthFailure } from './authFailure';

interface RequestOptions {
  token?: string | null;
  requestId?: string;
  idempotencyKey?: string;
  timeoutMs?: number;
  skipCache?: boolean;
  retryOnTimeout?: boolean;
}

const inFlightMap = new Map<string, Promise<ApiResponse<any>>>();
const apiCache = new Map<string, { data: ApiResponse<any>; timestamp: number }>();
const CACHE_TTL_MS = 60000;
const NETWORK_RETRY_DELAY_MS = 500;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type CapabilityListener = (version: string) => void;
let capListener: CapabilityListener | null = null;
export const onCapabilityVersion = (fn: CapabilityListener | null): void => { capListener = fn; };

export function clearApiCache(): void {
  apiCache.clear();
  inFlightMap.clear();
}

function isReadOnlyOp(op: string, idempKey?: string): boolean {
  if (idempKey) return false;
  return (
    op.endsWith('.list') ||
    op.endsWith('.get') ||
    op.endsWith('.search') ||
    op.endsWith('.overview') ||
    op.endsWith('.getBalance') ||
    op.endsWith('.financialSummary') ||
    op.endsWith('.combined')
  );
}

export async function sendApiRequest<T = unknown>(
  operation: string,
  payload: Record<string, unknown> = {},
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const startMs = Date.now();
  const config = getRuntimeConfig();
  const url = config.appsScriptUrl;
  const requestId = options.requestId || generateRequestId();
  const idempKey = options.idempotencyKey || (payload.idempotency_key as string | undefined) || undefined;
  const isReadOnly = isReadOnlyOp(operation, idempKey);
  const cacheKey = isReadOnly ? `${operation}:${JSON.stringify(payload)}:${options.token || ''}` : '';

  if (!isReadOnly) {
    apiCache.clear();
  } else if (!options.skipCache) {
    const cached = apiCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data as ApiResponse<T>;
    }
  }

  if (!import.meta.env.PROD && config.useMockData) {
    const { handleMockApiRequest } = await import('./mockDataStore');
    const res = await handleMockApiRequest<T>(operation, payload, requestId);
    if (!res?.ok && res?.error && shouldTriggerAuthFailure(operation, res.error.code, res.error.message)) notifyAuthFailure(res.error.message);
    if (res?.ok && typeof res.meta?.capabilitiesVersion === 'string') {
      capListener?.(res.meta.capabilitiesVersion);
    }
    if (isReadOnly && res && res.ok) {
      apiCache.set(cacheKey, { data: res, timestamp: Date.now() });
    }
    console.log(`[API Timing (Mock)] ${operation} completed in ${Date.now() - startMs}ms`);
    return res;
  }

  if (isReadOnly && inFlightMap.has(cacheKey)) return inFlightMap.get(cacheKey) as Promise<ApiResponse<T>>;
  const bodyData = { apiVersion: '1', operation, token: options.token || undefined, identityToken: options.token || undefined, idempotencyKey: idempKey, requestId, data: payload, payload };
  if (!url) throw new ApiClientError({ code: 'CONFIGURATION_ERROR', message: 'Apps Script API URL is not configured. Set VITE_APPS_SCRIPT_URL.' }, requestId);

  const timeoutMs = options.timeoutMs || 60000;
  const maxAttempts = options.retryOnTimeout === false ? 1 : 2;
  const exec = async (): Promise<ApiResponse<T>> => {
    let failTag: string | null = null;
    try {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await fetch(url, {
            method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(bodyData), redirect: 'follow', signal: controller.signal,
          });
          clearTimeout(timeoutId);
          if (!response.ok) { failTag = 'network'; throw new ApiNetworkError(`HTTP Error ${response.status}: ${response.statusText}`); }
          let json: ApiResponse<T>;
          try { json = await response.json(); } catch {
            failTag = 'network'; throw new ApiNetworkError('Backend returned invalid response (HTML or non-JSON)');
          }
          if (!json.ok && json.error) {
            if (shouldTriggerAuthFailure(operation, json.error.code, json.error.message)) notifyAuthFailure(json.error.message);
            failTag = 'error'; throw new ApiClientError(json.error, json.meta?.requestId || requestId);
          }
          if (json.ok && typeof json.meta?.capabilitiesVersion === 'string') capListener?.(json.meta.capabilitiesVersion);
          if (isReadOnly && json.ok) apiCache.set(cacheKey, { data: json, timestamp: Date.now() });
          failTag = null;
          return json;
        } catch (err: unknown) {
          clearTimeout(timeoutId);
          if (err instanceof ApiClientError || err instanceof ApiNetworkError) { failTag = err instanceof ApiNetworkError ? 'network' : 'error'; throw err; }
          if ((err as Error)?.name === 'AbortError') {
            if (attempt + 1 < maxAttempts) { console.warn(`[API Timing] ${operation} timed out after ${Math.round(timeoutMs / 1000)}s, retrying once...`); continue; }
            failTag = 'timeout'; throw new ApiNetworkError(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
          }
          const rawMsg = (err as Error)?.message || '';
          if (attempt + 1 < maxAttempts) {
            console.warn(`[API Timing] ${operation} network error (${rawMsg || 'unknown'}), retrying in ${NETWORK_RETRY_DELAY_MS}ms...`);
            await wait(NETWORK_RETRY_DELAY_MS);
            continue;
          }
          failTag = 'network';
          throw new ApiNetworkError(rawMsg ? `Network request failed: ${rawMsg}` : 'Network request failed', err);
        }
      }
      failTag = 'timeout';
      throw new ApiNetworkError(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
    } finally {
      if (isReadOnly) inFlightMap.delete(cacheKey);
      const elapsed = Date.now() - startMs;
      console.log(failTag ? `[API Timing] ${operation} failed after ${elapsed}ms (${failTag})` : `[API Timing] ${operation} completed in ${elapsed}ms`);
    }
  };

  const promise = exec();
  if (isReadOnly) inFlightMap.set(cacheKey, promise);
  return promise;
}
