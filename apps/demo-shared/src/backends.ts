export interface Backend {
  readonly id: string;
  readonly label: string;
  /** Endpoint of the HTTP contract, or `undefined` when the built-in sample data is used. */
  readonly url: string | undefined;
}

/** Where the reference backends listen (see backend/README.md). */
export const BACKENDS: readonly Backend[] = [
  { id: 'sample', label: 'Built-in sample data', url: undefined },
  { id: 'python', label: 'Python backend (8081)', url: 'http://localhost:8081/api/images' },
  { id: 'csharp', label: 'C# backend (8082)', url: 'http://localhost:8082/api/images' },
  { id: 'java', label: 'Java backend (8083)', url: 'http://localhost:8083/api/images' },
  { id: 'custom', label: 'Custom URL…', url: undefined },
];

/** The in-repo fake cloud (`npm run mock-cloud`) that stands in for S3, Azure and an HTTP backend. */
export const MOCK_ORIGIN = 'http://localhost:9100';
export const MOCK_SAS = 'sv=2022-11-02&sp=rl&se=2099-01-01T00:00:00Z&sig=demo';
