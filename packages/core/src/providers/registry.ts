import { ImageLibraryError } from '../errors.js';
import type { ImageProvider, ResolvedUrl } from '../types.js';
import type { Fetcher } from './cloud-http.js';

/** Settings an app gives the element for a built-in source (attributes, plus two hooks as properties). */
export interface SourceConfig {
  endpoint?: string | undefined;
  sasToken?: string | undefined;
  publicBaseUrl?: string | undefined;
  imageTypes?: string | undefined;
  urlResolver?: ((key: string) => string | ResolvedUrl | Promise<string | ResolvedUrl>) | undefined;
  listUrlResolver?: ((url: string) => string | Promise<string>) | undefined;
  withCredentials?: boolean | undefined;
  requestHeaders?: ((url: string) => Record<string, string> | Promise<Record<string, string>>) | undefined;
  fetcher?: Fetcher | undefined;
}

export type ProviderFactory = (config: SourceConfig) => Promise<ImageProvider>;

function need(value: string | undefined, source: string, attribute: string): string {
  if (!value) throw new ImageLibraryError('LIST_FAILED', `source="${source}" needs the ${attribute} attribute.`);
  return value;
}

/** Built-in sources load on demand, so an app that never uses one never downloads it. */
const factories = new Map<string, ProviderFactory>([
  [
    's3',
    async (config) => {
      const { S3Provider } = await import('./s3-provider.js');
      return new S3Provider({ ...config, endpoint: need(config.endpoint, 's3', 'endpoint') });
    },
  ],
  [
    'http',
    async (config) => {
      const { HttpImageProvider } = await import('./http-provider.js');
      return new HttpImageProvider({
        url: need(config.endpoint, 'http', 'endpoint'),
        withCredentials: config.withCredentials,
        requestHeaders: config.requestHeaders,
        fetcher: config.fetcher,
      });
    },
  ],
  [
    'azure',
    async (config) => {
      const { AzureBlobProvider } = await import('./azure-provider.js');
      return new AzureBlobProvider({
        ...config,
        containerUrl: need(config.endpoint, 'azure', 'endpoint'),
        ...(config.sasToken ? { sasToken: config.sasToken } : {}),
      });
    },
  ],
]);

/** Adds a source name (for the HTTP provider, or your own). */
export function registerSource(name: string, factory: ProviderFactory): void {
  factories.set(name, factory);
}

export function createSource(name: string, config: SourceConfig): Promise<ImageProvider> {
  const factory = factories.get(name);
  if (!factory) return Promise.reject(new ImageLibraryError('LIST_FAILED', `Unknown source "${name}".`));
  return factory(config);
}
