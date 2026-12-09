import { ImageLibraryError } from '../errors.js';

/** `fetch`, injected so providers can be tested without a network. */
export interface FetchInit {
  signal?: AbortSignal | undefined;
  credentials?: 'include' | undefined;
  headers?: Record<string, string> | undefined;
}
export type Fetcher = (url: string, init?: FetchInit) => Promise<Response>;

export const defaultFetcher: Fetcher = (url, init) =>
  fetch(url, {
    ...(init?.signal ? { signal: init.signal } : {}),
    ...(init?.credentials ? { credentials: init.credentials } : {}),
    ...(init?.headers ? { headers: init.headers } : {}),
  });

// What S3 and Azure say when a presigned URL or SAS token has run out.
const EXPIRED = /ExpiredToken|Request has expired|Signature not valid in the specified time frame/i;

/** Sends the request, turning a transport failure into a typed error. HTTP status is the caller's business. */
export async function request(fetcher: Fetcher, url: string, init: FetchInit = {}): Promise<Response> {
  const { signal } = init;
  try {
    return await fetcher(url, init);
  } catch (error) {
    if (signal?.aborted) throw new ImageLibraryError('ABORTED', 'Request aborted', { cause: error });
    // A blocked cross-origin call and an unreachable host look the same to script.
    throw new ImageLibraryError(
      'CORS',
      'Could not reach the server. Check the URL, and that its CORS rules allow GET from this site.',
      { cause: error },
    );
  }
}

/** GET a listing as text, turning transport and HTTP failures into typed errors. */
export async function getText(fetcher: Fetcher, url: string, signal?: AbortSignal): Promise<string> {
  const response = await request(fetcher, url, { signal });
  const body = await response.text();
  if (response.ok) return body;
  const expired = EXPIRED.test(body);
  throw new ImageLibraryError(
    expired ? 'EXPIRED' : 'LIST_FAILED',
    expired ? 'The access link has expired. Get a fresh one.' : `The storage endpoint answered ${response.status}.`,
  );
}

/** Percent-encodes each path segment, keeping the slashes. */
export const encodeKey = (key: string): string => key.split('/').map(encodeURIComponent).join('/');
