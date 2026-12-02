import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../.env');
const backendEnvPath = path.resolve(__dirname, '../../.env');

// Load root .env first, then allow backend/.env to override if present
dotenv.config({ path: rootEnvPath });
dotenv.config({ path: backendEnvPath, override: true });

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  MONGODB_URI: z.string().default(''),
  AI_PROVIDER: z.enum(['openai', 'gemini']).default('openai'),
  OPENAI_API_KEY: z.string().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  SEARCH_PROVIDER: z.enum(['tavily', 'serper']).default('tavily'),
  TAVILY_API_KEY: z.string().default(''),
  SERPER_API_KEY: z.string().default(''),
  RESEARCH_MAX_RESULTS_PER_QUERY: z.coerce.number().int().min(1).max(15).default(5),
  EXTERNAL_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(2000).max(60000).default(15000),
  DUPLICATE_RUN_WINDOW_HOURS: z.coerce.number().min(0).max(720).default(24),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(overrides?: Partial<Record<keyof AppEnv, string>>): AppEnv {
  const merged = { ...process.env, ...overrides };
  return envSchema.parse(merged);
}

export const env: AppEnv = loadEnv();

export interface IntegrationStatus {
  mongodb: {
    configured: boolean;
    uriSet: boolean;
    missingReason?: string;
  };
  ai: {
    configured: boolean;
    provider: 'openai' | 'gemini';
    model: string;
    missingReason?: string;
  };
  search: {
    configured: boolean;
    provider: 'tavily' | 'serper';
    missingReason?: string;
  };
}

export function getIntegrationStatus(currentEnv: AppEnv = env): IntegrationStatus {
  const mongodbConfigured = currentEnv.MONGODB_URI.trim().length > 0;
  const aiKey =
    currentEnv.AI_PROVIDER === 'openai'
      ? currentEnv.OPENAI_API_KEY.trim()
      : currentEnv.GEMINI_API_KEY.trim();
  const aiModel =
    currentEnv.AI_PROVIDER === 'openai' ? currentEnv.OPENAI_MODEL : currentEnv.GEMINI_MODEL;

  const searchKey =
    currentEnv.SEARCH_PROVIDER === 'tavily'
      ? currentEnv.TAVILY_API_KEY.trim()
      : currentEnv.SERPER_API_KEY.trim();

  return {
    mongodb: {
      configured: mongodbConfigured,
      uriSet: mongodbConfigured,
      missingReason: mongodbConfigured
        ? undefined
        : 'MONGODB_URI is not set in environment variables.',
    },
    ai: {
      configured: aiKey.length > 0,
      provider: currentEnv.AI_PROVIDER,
      model: aiModel,
      missingReason:
        aiKey.length > 0
          ? undefined
          : `${currentEnv.AI_PROVIDER === 'openai' ? 'OPENAI_API_KEY' : 'GEMINI_API_KEY'} is not configured.`,
    },
    search: {
      configured: searchKey.length > 0,
      provider: currentEnv.SEARCH_PROVIDER,
      missingReason:
        searchKey.length > 0
          ? undefined
          : `${currentEnv.SEARCH_PROVIDER === 'tavily' ? 'TAVILY_API_KEY' : 'SERPER_API_KEY'} is not configured.`,
    },
  };
}
