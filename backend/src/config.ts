import { resolve } from 'node:path';

export interface BackendConfig {
  host: string;
  port: number;
  publicBaseUrl: string;
  dataDirectory: string;
  kiriApiKey: string | null;
  kiriBaseUrl: string;
  kiriScanMode: 'photo' | 'featureless';
  tripoApiKey: string | null;
  tripoBaseUrl: string;
  corsOrigins: string[];
}

export function loadConfig(
  environment: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
): BackendConfig {
  const port = parsePort(environment.PORT);
  const host = environment.HOST?.trim() || '127.0.0.1';
  const publicBaseUrl = stripTrailingSlash(
    environment.PUBLIC_BASE_URL?.trim() || `http://${host}:${port}`,
  );

  return {
    host,
    port,
    publicBaseUrl,
    dataDirectory: resolve(cwd, environment.GARMENT_DATA_DIR?.trim() || '../backend-data'),
    kiriApiKey: environment.KIRI_API_KEY?.trim() || null,
    kiriBaseUrl: stripTrailingSlash(
      environment.KIRI_BASE_URL?.trim() || 'https://api.kiriengine.app/api/v1/open',
    ),
    kiriScanMode: parseKiriScanMode(environment.KIRI_SCAN_MODE),
    tripoApiKey: environment.TRIPO_API_KEY?.trim() || null,
    tripoBaseUrl: stripTrailingSlash(
      environment.TRIPO_BASE_URL?.trim() || 'https://api.tripo3d.ai/v2/openapi',
    ),
    corsOrigins: (environment.CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}

function parseKiriScanMode(value: string | undefined): 'photo' | 'featureless' {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) return 'featureless';
  if (normalized === 'photo' || normalized === 'featureless') return normalized;
  throw new Error(`KIRI_SCAN_MODE non valida: ${value}`);
}

function parsePort(value: string | undefined): number {
  if (!value) return 8787;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`PORT non valida: ${value}`);
  }
  return port;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}
