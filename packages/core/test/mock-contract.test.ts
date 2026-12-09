import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMockCloud } from '../../../tools/mock-cloud/mock-cloud.mjs';

// The demo's mock server must itself satisfy the shared fixtures, or the demo would teach the wrong contract.
const dir = join(__dirname, '..', '..', '..', 'backend', 'contract-fixtures');
const fixtures = readdirSync(dir)
  .filter((name) => name.endsWith('.json'))
  .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as { name: string; request: { path: string; query: Record<string, string> }; response: { status: number; body: unknown } });

/** Every field in `expected` must appear in `actual`; extra fields on the server side are fine. */
function contains(actual: unknown, expected: unknown, at = ''): string[] {
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) return [`${at}: expected ${expected.length} entries`];
    return expected.flatMap((entry, i) => contains(actual[i], entry, `${at}[${i}]`));
  }
  if (typeof expected === 'object' && expected !== null) {
    if (typeof actual !== 'object' || actual === null) return [`${at}: expected an object`];
    return Object.entries(expected).flatMap(([key, value]) => contains((actual as Record<string, unknown>)[key], value, `${at}.${key}`));
  }
  return actual === expected ? [] : [`${at}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`];
}

// Cursor paging and signed URLs are cloud-backed behaviour the local-disk mock does not imitate.
const LOCAL = fixtures.filter((f) => !['list-cursor', 'item-refresh', 'error-expired', 'error-unauthorised'].includes(f.name));

describe('mock HTTP backend', () => {
  const cloud = createMockCloud();
  for (const fixture of LOCAL) {
    it(`satisfies ${fixture.name}`, () => {
      const url = new URL(`http://mock${fixture.request.path}`);
      for (const [key, value] of Object.entries(fixture.request.query)) url.searchParams.set(key, value);
      const result = cloud.handle({ url: url.href });
      expect(result.status).toBe(fixture.response.status);
      expect(contains(JSON.parse(result.body), fixture.response.body)).toEqual([]);
    });
  }

  it('serves the files its listings point at', () => {
    expect(cloud.handle({ url: 'http://mock/api/images/file?path=nature%2Faurora.jpg' })).toMatchObject({ status: 200, headers: { 'content-type': 'image/svg+xml' } });
    expect(cloud.handle({ url: 'http://mock/api/images/file?path=nature%2Fraw%2FIMG_0042.heic' }).headers['content-type']).toBe('image/heic');
    expect(cloud.handle({ url: 'http://mock/api/images/file?path=notes.txt' }).status).toBe(404);
  });
});
