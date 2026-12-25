import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDefaultState } from './defaultState.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? '/tmp/nexus-ai-bridge' : path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

let stateCache = null;

export async function loadStore() {
  if (stateCache) return stateCache;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    stateCache = JSON.parse(raw);
    return stateCache;
  } catch {
    stateCache = createDefaultState();
    await saveStore(stateCache);
    return stateCache;
  }
}

export async function saveStore(nextState) {
  stateCache = nextState;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(stateCache, null, 2), 'utf8');
    await fs.rename(tmpPath, STORE_PATH);
  } catch {
    // Keep in-memory cache if filesystem is read-only
  }
  return stateCache;
}

export async function resetStore() {
  const fresh = createDefaultState();
  return saveStore(fresh);
}

export function maskSecret(value) {
  if (!value || typeof value !== 'string') return '';
  if (value.length <= 8) return '••••••••';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

export function sanitizeStateForClient(state) {
  return {
    ...state,
    connectors: state.connectors.map((c) => {
      const { apiKey, ...rest } = c;
      return {
        ...rest,
        hasApiKey: Boolean(apiKey && apiKey.trim().length > 0),
        apiKeyMasked: maskSecret(apiKey),
      };
    }),
  };
}
