import { BACKENDS, MOCK_ORIGIN, MOCK_SAS } from './backends.js';

export type SourceId = 'array' | 's3' | 'azure' | 'http';
export type ThemeId = 'default' | 'brand' | 'dark';
export type LayoutId = 'default' | 'carousel';
export const LAYOUT_LABELS: Readonly<Record<LayoutId, string>> = { default: 'Viewer: classic', carousel: 'Viewer: carousel' };

export const SOURCE_LABELS: Readonly<Record<SourceId, string>> = {
  array: 'URL array',
  s3: 'S3 bucket',
  azure: 'Azure container',
  http: 'HTTP backend',
};
export const THEME_LABELS: Readonly<Record<ThemeId, string>> = {
  default: 'Default (Bootstrap)',
  brand: 'Harbour brand (Sass)',
  dark: 'Dark',
};

export interface DemoOptions {
  source: SourceId;
  /** Id from `BACKENDS`; only meaningful for the `http` source. */
  backend: string;
  /** Endpoint typed into the custom-URL box. */
  customUrl: string;
  theme: ThemeId;
  metadata: boolean;
  layout: LayoutId;
  /** 1-based image to open on load (for screenshots and docs), or 0. */
  open: number;
}

const isSource = (value: string | null): value is SourceId => value === 'array' || value === 's3' || value === 'azure' || value === 'http';

/**
 * Reads the page's query string. `?api=URL` picks an HTTP backend, `?mode=dark` the dark theme,
 * `?theme=brand` the brand theme, `?source=`, `?layout=carousel`, `?metadata=1` and `?open=N` as documented in docs/GETTING-STARTED.md.
 */
export function readOptions(search: string): DemoOptions {
  const params = new URLSearchParams(search);
  const api = params.get('api') ?? '';
  const requested = params.get('source');
  const backendParam = params.get('backend');
  const theme: ThemeId = params.get('mode') === 'dark' || params.get('theme') === 'dark' ? 'dark' : params.get('theme') === 'brand' ? 'brand' : 'default';
  return {
    source: isSource(requested) ? requested : api ? 'http' : 'array',
    backend: api ? 'custom' : BACKENDS.some((b) => b.id === backendParam) ? backendParam! : 'python',
    customUrl: api,
    theme,
    metadata: params.get('metadata') === '1',
    layout: params.get('layout') === 'carousel' ? 'carousel' : 'default',
    open: Number(params.get('open')) || 0,
  };
}

/** Attributes for `<kanoza-image-library>` for the chosen source; `items` is set only for the array source. */
export interface SourceProps {
  source?: string;
  endpoint?: string;
  sasToken?: string;
  useSampleData: boolean;
  /** Empty when the endpoint is not ready yet (custom URL not typed). */
  ready: boolean;
}

export function sourceProps(options: Pick<DemoOptions, 'source' | 'backend' | 'customUrl'>): SourceProps {
  switch (options.source) {
    case 's3':
      return { source: 's3', endpoint: `${MOCK_ORIGIN}/s3`, useSampleData: false, ready: true };
    case 'azure':
      return { source: 'azure', endpoint: `${MOCK_ORIGIN}/azure/images`, sasToken: MOCK_SAS, useSampleData: false, ready: true };
    case 'http': {
      const url = options.backend === 'custom' ? options.customUrl.trim() : BACKENDS.find((b) => b.id === options.backend)?.url;
      // The mock cloud also speaks the contract, so the demo has an HTTP source with nothing else running.
      const endpoint = url ?? `${MOCK_ORIGIN}/api/images`;
      return { source: 'http', endpoint, useSampleData: false, ready: Boolean(endpoint) };
    }
    default:
      return { useSampleData: true, ready: true };
  }
}
