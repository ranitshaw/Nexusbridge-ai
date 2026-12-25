import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDefaultState } from './defaultState.mjs';
import { decryptSecret, encryptSecret } from './security.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS ? '/tmp/nexus-ai-bridge' : path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const KEY_PATH = path.join(DATA_DIR, '.master.key');

let stateCache = null;
let masterKeyCache = null;
let writeQueue = Promise.resolve();

async function getMasterKey() {
  if (masterKeyCache) return masterKeyCache;
  if (process.env.NEXUS_MASTER_KEY) {
    masterKeyCache = crypto.createHash('sha256').update(process.env.NEXUS_MASTER_KEY).digest();
    return masterKeyCache;
  }
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const hex = (await fs.readFile(KEY_PATH, 'utf8')).trim();
    if (/^[0-9a-f]{64}$/i.test(hex)) {
      masterKeyCache = Buffer.from(hex, 'hex');
      return masterKeyCache;
    }
  } catch {
    // Generate new master key below
  }
  const key = crypto.randomBytes(32);
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(KEY_PATH, key.toString('hex'), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Fallback to in-memory key in read-only environments
  }
  masterKeyCache = key;
  return masterKeyCache;
}

export async function loadStore() {
  if (stateCache) return stateCache;
  const masterKey = await getMasterKey();
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.connectors)) {
      for (const c of parsed.connectors) {
        if (c.apiKey) c.apiKey = decryptSecret(c.apiKey, masterKey);
      }
    }
    stateCache = parsed;
    return stateCache;
  } catch {
    stateCache = createDefaultState();
    await saveStore(stateCache);
    return stateCache;
  }
}

export async function saveStore(nextState) {
  stateCache = nextState;
  const masterKey = await getMasterKey();

  const serialized = {
    ...nextState,
    connectors: (nextState.connectors || []).map((c) => ({
      ...c,
      apiKey: c.apiKey ? encryptSecret(c.apiKey, masterKey) : '',
    })),
  };

  writeQueue = writeQueue.then(async () => {
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const tmpPath = `${STORE_PATH}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(serialized, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
      });
      await fs.rename(tmpPath, STORE_PATH);
    } catch {
      // Keep in-memory cache if filesystem is read-only
    }
  });

  await writeQueue;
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
