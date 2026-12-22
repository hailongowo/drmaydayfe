export type AppEnv = 'development' | 'staging' | 'production';

export type WebEnvironment = {
  apiBaseUrl: string;
  env: AppEnv;
};

export function readEnvironment(): WebEnvironment {
  const rawEnv = (import.meta.env.VITE_APP_ENV as string | undefined)?.trim().toLowerCase() || 'development';
  const env: AppEnv = rawEnv === 'production' || rawEnv === 'staging' ? rawEnv : 'development';
  const rawUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || 'http://localhost:8080';
  const normalized = rawUrl.replace(/\/+$/, '');

  if (env !== 'development' && !normalized.startsWith('https://')) {
    throw new Error('VITE_API_BASE_URL must use https:// outside development.');
  }

  return { apiBaseUrl: normalized, env };
}
