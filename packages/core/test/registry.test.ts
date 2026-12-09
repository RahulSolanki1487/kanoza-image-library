import { describe, expect, it } from 'vitest';
import { createSource, registerSource } from '../src/providers/registry.js';
import { S3Provider } from '../src/providers/s3-provider.js';
import { HttpImageProvider } from '../src/providers/http-provider.js';
import { AzureBlobProvider } from '../src/providers/azure-provider.js';
import type { ImageProvider } from '../src/types.js';

describe('source registry', () => {
  it('builds the built-in sources from their settings', async () => {
    expect(await createSource('s3', { endpoint: 'https://b.s3.amazonaws.com' })).toBeInstanceOf(S3Provider);
    expect(await createSource('http', { endpoint: 'https://api.example.com/api/images' })).toBeInstanceOf(HttpImageProvider);
    expect(await createSource('azure', { endpoint: 'https://a.blob.core.windows.net/c', sasToken: 'sv=1' })).toBeInstanceOf(AzureBlobProvider);
  });

  it('says which attribute is missing', async () => {
    await expect(createSource('s3', {})).rejects.toThrow('source="s3" needs the endpoint attribute.');
    await expect(createSource('azure', {})).rejects.toMatchObject({ code: 'LIST_FAILED' });
    await expect(createSource('http', {})).rejects.toThrow('source="http" needs the endpoint attribute.');
  });

  it('rejects unknown names', async () => {
    await expect(createSource('ftp', {})).rejects.toThrow('Unknown source "ftp".');
  });

  it('lets an app register its own source without touching the library', async () => {
    const custom: ImageProvider = { list: async () => ({ folders: [], items: [], page: 1, pageSize: 1 }) };
    registerSource('custom', async () => custom);
    expect(await createSource('custom', {})).toBe(custom);
  });
});
