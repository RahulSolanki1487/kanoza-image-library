export const FRAMEWORKS = { react: 5173, vue: 5174, angular: 5175 } as const;
export type Framework = keyof typeof FRAMEWORKS;
export const frameworkNames = Object.keys(FRAMEWORKS) as Framework[];

export const appUrl = (framework: Framework, query = '') => `http://localhost:${FRAMEWORKS[framework]}/${query ? `?${query}` : ''}`;

export const MOCK_API = 'http://localhost:9100/api/images';

/** The reference backends and where they listen; see backend/README.md. */
export const BACKENDS = {
  python: 'http://localhost:8081/api/images',
  csharp: 'http://localhost:8082/api/images',
  java: 'http://localhost:8083/api/images',
} as const;
