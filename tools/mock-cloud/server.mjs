// Serves the mock S3 bucket and Azure container for the demo: `node tools/mock-cloud/server.mjs [port]`.
import { createServer } from 'node:http';
import { createMockCloud } from './mock-cloud.mjs';

const port = Number(process.argv[2] ?? process.env.PORT ?? 9100);
const cloud = createMockCloud();

createServer((request, response) => {
  const { status, headers, body } = cloud.handle({ method: request.method, url: `http://localhost:${port}${request.url}` });
  response.writeHead(status, headers);
  response.end(body);
}).listen(port, () => {
  console.log(`Mock cloud on http://localhost:${port}`);
  console.log(`  S3:    endpoint=http://localhost:${port}/s3`);
  console.log(`  HTTP:  source=http endpoint=http://localhost:${port}/api/images`);
  console.log(`  Azure: endpoint=http://localhost:${port}/azure/images  sas-token=sv=2022-11-02&sp=rl&se=2099-01-01T00:00:00Z&sig=demo`);
});
