import { resolve } from 'node:path';

import { ArtifactProcessor } from './artifact-processor.js';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { KiriProvider } from './kiri-provider.js';
import { JobRepository } from './repository.js';

try {
  process.loadEnvFile(resolve(process.cwd(), '.env.local'));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const config = loadConfig();
const repository = new JobRepository(resolve(config.dataDirectory, 'jobs.json'));
await repository.initialize();
const provider = new KiriProvider(config.kiriApiKey, config.kiriBaseUrl);
const artifactProcessor = new ArtifactProcessor(config.dataDirectory, config.publicBaseUrl);
const app = await buildApp({ config, provider, repository, artifactProcessor });

await app.listen({ host: config.host, port: config.port });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().finally(() => process.exit(0));
  });
}
