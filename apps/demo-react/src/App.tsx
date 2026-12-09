import { useEffect, useRef, useState } from 'react';
import type { KanozaImageLibrary, ThemeMode } from '@kanoza/image-library';
import { demoImages } from './demo-data.js';

declare module 'react' {
  // React's typing hook for custom elements is a namespace, so the rule is disabled here only.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'kanoza-image-library': React.DetailedHTMLProps<React.HTMLAttributes<KanozaImageLibrary>, KanozaImageLibrary> & {
        items?: unknown;
        theme?: ThemeMode;
        'page-size'?: number;
        columns?: string;
        fit?: 'cover' | 'contain';
        source?: string;
        endpoint?: string;
        'sas-token'?: string;
        'show-metadata'?: boolean;
        'slideshow-interval'?: number;
      };
    }
  }
}

// Teal brand. On dark backgrounds a lighter teal keeps text contrast above 4.5:1.
const brandFor = (theme: ThemeMode): React.CSSProperties =>
  ({
    '--kz-accent': theme === 'dark' ? '#2dd4bf' : '#0f766e',
    '--kz-accent-contrast': theme === 'dark' ? '#042f2e' : '#ffffff',
    '--kz-radius': '1rem',
    '--kz-grid-gap': '1rem',
  }) as React.CSSProperties;

type Source = 'array' | 's3' | 'azure' | 'http';
const MOCK_ORIGIN = 'http://localhost:9100'; // npm run mock-cloud
const MOCK_SAS = 'sv=2022-11-02&sp=rl&se=2099-01-01T00:00:00Z&sig=demo';
const SOURCES: Record<Source, { label: string; props: Record<string, string | undefined> }> = {
  array: { label: 'URL array', props: {} },
  s3: { label: 'S3 bucket', props: { source: 's3', endpoint: `${MOCK_ORIGIN}/s3` } },
  http: { label: 'HTTP backend', props: { source: 'http', endpoint: new URLSearchParams(window.location.search).get('api') ?? `${MOCK_ORIGIN}/api/images` } },
  azure: { label: 'Azure container', props: { source: 'azure', endpoint: `${MOCK_ORIGIN}/azure/images`, 'sas-token': MOCK_SAS } },
};

export function App() {
  const params = new URLSearchParams(window.location.search);
  const [theme, setTheme] = useState<ThemeMode>(params.get('theme') === 'dark' ? 'dark' : 'light');
  const [branded, setBranded] = useState(params.get('brand') === '1');
  const [source, setSource] = useState<Source>(((s) => (s === 's3' || s === 'azure' || s === 'http' ? s : 'array'))(params.get('source')));
  const [error, setError] = useState('');
  const [metadata, setMetadata] = useState(params.get('metadata') === '1');
  const [selected, setSelected] = useState('Nothing selected yet');
  const ref = useRef<KanozaImageLibrary>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-bs-theme', theme);
  }, [theme]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onSelect = (event: Event) => setSelected((event as CustomEvent).detail.item.title);
    el.addEventListener('kanoza-select', onSelect);
    const onError = (event: Event) => setError((event as CustomEvent).detail.message);
    el.addEventListener('kanoza-error', onError);
    // ?open=N opens image N straight away (handy for screenshots and docs).
    const open = Number(params.get('open'));
    if (open > 0) void el.updateComplete.then(() => el.open(open - 1));
    return () => {
      el.removeEventListener('kanoza-select', onSelect);
      el.removeEventListener('kanoza-error', onError);
    };
  }, [source]);

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <h1 className="h4 m-0 me-auto">Kanoza Image Library · React demo</h1>
        <div className="btn-group" role="group" aria-label="Colour mode">
          {(['light', 'dark'] as const).map((mode) => (
            <button key={mode} type="button" className={`btn btn-sm btn-outline-secondary${theme === mode ? ' active' : ''}`}
              aria-pressed={theme === mode} onClick={() => setTheme(mode)}>
              {mode}
            </button>
          ))}
        </div>
        <select className="form-select form-select-sm w-auto" aria-label="Image source" value={source}
          onChange={(e) => { setError(''); setSource(e.target.value as Source); }}>
          {(Object.keys(SOURCES) as Source[]).map((key) => <option key={key} value={key}>{SOURCES[key].label}</option>)}
        </select>
        <div className="form-check form-switch m-0">
          <input className="form-check-input" type="checkbox" id="brand" checked={branded} onChange={(e) => setBranded(e.target.checked)} />
          <label className="form-check-label" htmlFor="brand">Teal brand</label>
        </div>
        <div className="form-check form-switch m-0">
          <input className="form-check-input" type="checkbox" id="metadata" checked={metadata} onChange={(e) => setMetadata(e.target.checked)} />
          <label className="form-check-label" htmlFor="metadata">Details panel open</label>
        </div>
      </div>
      <p className="text-body-secondary small">Last selected: <strong>{selected}</strong> (click an image to open the viewer; press ? inside it for shortcuts)</p>
      {error && <div className="alert alert-warning py-2 small" role="alert">{error}{source !== 'array' && <> Is <code>npm run mock-cloud</code> running?</>}</div>}
      <kanoza-image-library key={source} ref={ref} {...SOURCES[source].props} items={source === 'array' ? demoImages : undefined} page-size={24} theme={theme} show-metadata={metadata} slideshow-interval={3000} style={branded ? brandFor(theme) : undefined} />
    </main>
  );
}
