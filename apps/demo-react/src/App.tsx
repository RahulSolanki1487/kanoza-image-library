import { useEffect, useState } from 'react';
import { KanozaImageLibrary, type KanozaEvent } from '@kanoza/image-library-react';
import {
  BACKENDS,
  LAYOUT_LABELS,
  SOURCE_LABELS,
  THEME_LABELS,
  applyTheme,
  demoImages,
  readOptions,
  sourceProps,
  layoutProps,
  type LayoutId,
  type SourceId,
  type ThemeId,
} from '@kanoza/demo-shared';

const initial = readOptions(window.location.search);

export function App() {
  const [source, setSource] = useState<SourceId>(initial.source);
  const [backend, setBackend] = useState(initial.backend);
  const [customUrl, setCustomUrl] = useState(initial.customUrl);
  const [theme, setTheme] = useState<ThemeId>(initial.theme);
  const [metadata, setMetadata] = useState(initial.metadata);
  const [layout, setLayout] = useState<LayoutId>(initial.layout);
  const [selected, setSelected] = useState('Nothing selected yet');
  const [error, setError] = useState('');
  const props = sourceProps({ source, backend, customUrl });

  useEffect(() => applyTheme(theme), [theme]);

  const onReady = (event: KanozaEvent<'kanoza-ready'>) => {
    // ?open=N opens image N straight away (handy for screenshots and docs).
    const el = event.currentTarget as unknown as { open(index: number): void };
    if (initial.open > 0) el.open(initial.open - 1);
  };

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <h1 className="h4 m-0 me-auto">Kanoza Image Library · React</h1>
        <select className="form-select form-select-sm w-auto" aria-label="Theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemeId)}>
          {(Object.keys(THEME_LABELS) as ThemeId[]).map((key) => <option key={key} value={key}>{THEME_LABELS[key]}</option>)}
        </select>
        <select className="form-select form-select-sm w-auto" aria-label="Image source" value={source}
          onChange={(e) => { setError(''); setSource(e.target.value as SourceId); }}>
          {(Object.keys(SOURCE_LABELS) as SourceId[]).map((key) => <option key={key} value={key}>{SOURCE_LABELS[key]}</option>)}
        </select>
        {source === 'http' && (
          <>
            <select className="form-select form-select-sm w-auto" aria-label="Backend" value={backend}
              onChange={(e) => { setError(''); setBackend(e.target.value); }}>
              {BACKENDS.filter((b) => b.id !== 'sample').map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
            {backend === 'custom' && (
              <input className="form-control form-control-sm w-auto" aria-label="Custom backend URL" placeholder="https://host/api/images"
                value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} />
            )}
          </>
        )}
        <select className="form-select form-select-sm w-auto" aria-label="Layout" value={layout} onChange={(e) => setLayout(e.target.value as LayoutId)}>
          {(Object.keys(LAYOUT_LABELS) as LayoutId[]).map((key) => <option key={key} value={key}>{LAYOUT_LABELS[key]}</option>)}
        </select>
        <div className="form-check form-switch m-0">
          <input className="form-check-input" type="checkbox" id="metadata" checked={metadata} onChange={(e) => setMetadata(e.target.checked)} />
          <label className="form-check-label" htmlFor="metadata">Details panel open</label>
        </div>
      </div>
      <p className="text-body-secondary small">Last selected: <strong data-testid="selected">{selected}</strong> (click an image to open the viewer; press ? inside it for shortcuts)</p>
      {error && <div className="alert alert-warning py-2 small" role="alert">{error}{source !== 'array' && ' Is the backend (or npm run mock-cloud) running?'}</div>}
      {props.ready && (
        <KanozaImageLibrary
          key={`${source}|${props.endpoint ?? ''}`}
          items={props.useSampleData ? demoImages : undefined}
          source={props.source}
          endpoint={props.endpoint}
          sasToken={props.sasToken}
          pageSize={12}
          showMetadata={metadata}
          {...layoutProps(layout)}
          slideshowInterval={3000}
          onKanozaReady={onReady}
          onKanozaSelect={(e) => setSelected(e.detail.item.title ?? e.detail.item.id)}
          onKanozaError={(e) => setError(e.detail.message)}
        />
      )}
    </main>
  );
}
