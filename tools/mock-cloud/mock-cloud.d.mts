export interface MockRequest {
  method?: string;
  url: string;
}
export interface MockResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}
export function createMockCloud(options?: { now?: () => number }): {
  handle(request: MockRequest): MockResponse;
  objects: { key: string; type: string }[];
};
