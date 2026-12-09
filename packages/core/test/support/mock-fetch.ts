import { createMockCloud } from '../../../../tools/mock-cloud/mock-cloud.mjs';
import type { Fetcher } from '../../src/providers/cloud-http.js';

/** A `fetch` that talks to the in-memory mock cloud and records the URLs it was asked for. */
export function mockFetch(options?: { now?: () => number }) {
  const cloud = createMockCloud(options);
  const calls: string[] = [];
  const fetcher: Fetcher = async (url, init) => {
    calls.push(url);
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const { status, headers, body } = cloud.handle({ url });
    return new Response(status === 204 ? null : body, { status, headers });
  };
  return { fetcher, calls, cloud };
}

/** A fetcher that answers with a fixed body (recorded XML fixtures, error pages). */
export const replying =
  (body: string, status = 200): Fetcher =>
  async () =>
    new Response(body, { status });

export const S3_URL = 'http://mock/s3';
export const AZURE_URL = 'http://mock/azure/images';
export const SAS = 'sv=2022-11-02&sp=rl&se=2099-01-01T00:00:00Z&sig=abc';
