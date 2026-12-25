import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const outDir = path.join(rootDir, '.vercel', 'output');
const staticDir = path.join(outDir, 'static');
const funcDir = path.join(outDir, 'functions', 'api.func');

await fs.rm(outDir, { recursive: true, force: true });
await fs.mkdir(staticDir, { recursive: true });
await fs.mkdir(funcDir, { recursive: true });

// 1. Copy built frontend (dist/) -> .vercel/output/static/
await fs.cp(distDir, staticDir, { recursive: true });

// 2. Bundle Express API -> .vercel/output/functions/api.func/index.mjs
await esbuild.build({
  entryPoints: [path.join(rootDir, 'api', 'index.mjs')],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  outfile: path.join(funcDir, 'index.mjs'),
  banner: {
    js: `import { createRequire as __nexusCreateRequire } from 'node:module';
const require = __nexusCreateRequire(import.meta.url);`,
  },
});

await fs.writeFile(
  path.join(funcDir, 'package.json'),
  JSON.stringify({ type: 'module' }, null, 2),
  'utf8'
);

await fs.writeFile(
  path.join(funcDir, '.vc-config.json'),
  JSON.stringify(
    {
      runtime: 'nodejs22.x',
      handler: 'index.mjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: true,
    },
    null,
    2
  ),
  'utf8'
);

// 3. Routing config
await fs.writeFile(
  path.join(outDir, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '/api/(.*)', dest: '/api' },
        { handle: 'filesystem' },
        { src: '/(.*)', dest: '/index.html' },
      ],
    },
    null,
    2
  ),
  'utf8'
);

console.log('Built .vercel/output prebuilt bundle successfully.');
