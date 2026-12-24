import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { sendApiRequest, clearApiCache } from '../../src/api/apiClient';
import { ApiNetworkError, ApiClientError } from '../../src/api/apiErrors';
import { createScopeFetcher } from '../../src/context/appDataScopeFetcher';
import * as runtimeConfig from '../../src/config/runtimeConfig';

describe('Transient network failure retry and timing logs', () => {
  beforeEach(() => {
    clearApiCache();
    vi.spyOn(runtimeConfig, 'getRuntimeConfig').mockReturnValue({
      appsScriptUrl: 'https://script.google.com/macros/s/test/exec',
      useMockData: false,
      enableMockAuth: false,
      appEnv: 'production',
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    clearApiCache();
  });

  it('retries once on fetch TypeError (~500ms delay) and succeeds with no error shown', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const callTimes: number[] = [];

    globalThis.fetch = vi.fn().mockImplementation(async () => {
      callTimes.push(Date.now());
      if (callTimes.length === 1) throw new TypeError('Failed to fetch');
      return {
        ok: true,
        json: async () => ({ ok: true, data: { items: [1, 2] }, meta: { requestId: 'r1' } }),
      };
    }) as any;

    const res = await sendApiRequest<{ items: number[] }>('app.combined', {}, { token: 'tok', skipCache: true });
    expect(res.ok).toBe(true);
    expect(res.data?.items).toEqual([1, 2]);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(callTimes[1] - callTimes[0]).toBeGreaterThanOrEqual(450);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('network error (Failed to fetch), retrying in 500ms'));
    expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/\[API Timing\] app\.combined completed in \d+ms/));
  });

  it('throws the same ApiNetworkError after both attempts fail and logs "failed after Nms (network)"', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) as any;

    await expect(sendApiRequest('finances.combined', {}, { token: 'tok', skipCache: true }))
      .rejects.toMatchObject({ name: 'ApiNetworkError', message: 'Network request failed: Failed to fetch' });
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/\[API Timing\] finances\.combined failed after \d+ms \(network\)/));
    expect(logSpy).not.toHaveBeenCalledWith(expect.stringContaining('completed in'));
  });

  it('does not retry ApiClientError and logs failure instead of completed in', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Bad token' } }),
    }) as any;

    await expect(sendApiRequest('app.combined', {}, { token: 'bad', skipCache: true }))
      .rejects.toBeInstanceOf(ApiClientError);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/\[API Timing\] app\.combined failed after \d+ms \(error\)/));
  });

  it('scope fetcher auto-retries once on ApiNetworkError while keeping loading=true and error=null', async () => {
    let calls = 0;
    let resolveFirst!: (err: Error) => void;
    const firstErr = new Promise<never>((_res, rej) => { resolveFirst = rej; });

    const fetcher = createScopeFetcher<{ ok: boolean }>({
      fetcher: async () => {
        calls += 1;
        if (calls === 1) return firstErr;
        return { ok: true };
      },
    });

    const p = fetcher.get('tok');
    expect(fetcher.read().loading).toBe(true);
    expect(fetcher.read().error).toBeNull();

    resolveFirst(new ApiNetworkError('Network request failed: Failed to fetch'));
    await new Promise((r) => setTimeout(r, 50));
    expect(fetcher.read().loading).toBe(true);
    expect(fetcher.read().error).toBeNull();

    const result = await p;
    expect(result).toEqual({ ok: true });
    expect(calls).toBe(2);
    expect(fetcher.read().data).toEqual({ ok: true });
    expect(fetcher.read().loading).toBe(false);
    expect(fetcher.read().error).toBeNull();
    expect(fetcher.read().fresh).toBe(true);
  });

  it('scope fetcher surfaces terminal error after initial + auto-retry both fail with network error', async () => {
    let calls = 0;
    const fetcher = createScopeFetcher<{ ok: boolean }>({
      fetcher: async () => {
        calls += 1;
        throw new ApiNetworkError('Network request failed: Failed to fetch');
      },
    });

    const result = await fetcher.get('tok');
    expect(result).toBeNull();
    expect(calls).toBe(2);
    expect(fetcher.read().loading).toBe(false);
    expect(fetcher.read().error).toBe('Network request failed: Failed to fetch');
  });

  it('scope fetcher does not auto-retry non-network ApiClientError', async () => {
    let calls = 0;
    const fetcher = createScopeFetcher<{ ok: boolean }>({
      fetcher: async () => {
        calls += 1;
        throw new ApiClientError({ code: 'UNAUTHORIZED', message: 'Denied' });
      },
    });

    const result = await fetcher.get('tok');
    expect(result).toBeNull();
    expect(calls).toBe(1);
    expect(fetcher.read().loading).toBe(false);
    expect(fetcher.read().error).toBe('Denied');
  });
});
