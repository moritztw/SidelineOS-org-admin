import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SDK_SHIM_PATH = path.join(ROOT_DIR, 'src/sdk/shim.ts');

/** Verbindliche ImportMap-Externals aus SidelineOS-Core (index.html / pluginRuntime.ts). */
const CORE_IMPORTMAP_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  'lucide-react',
  '@sidelineos/plugin-sdk',
];

const cleanDist = process.argv.includes('--clean');

async function runBuild() {
  if (cleanDist) {
    await fs.rm(DIST_DIR, { recursive: true, force: true });
  }
  await fs.mkdir(DIST_DIR, { recursive: true });

  // 1. Frontend-Bundle für Browser-ImportMap (dist/client.js)
  await build({
    entryPoints: [path.join(ROOT_DIR, 'src/frontend/index.tsx')],
    outfile: path.join(DIST_DIR, 'client.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2022'],
    jsx: 'automatic',
    sourcemap: false,
    minify: false,
    external: CORE_IMPORTMAP_EXTERNALS,
  });

  // 2. Backend-Bundle für Node.js PluginRuntimeLoader (dist/server.js)
  // @sidelineos/plugin-sdk wird auf den leichtgewichtigen Shim aufgelöst,
  // damit dist/server.js im isolierten PLUGIN_DATA_DIR ohne node_modules lädt.
  await build({
    entryPoints: [path.join(ROOT_DIR, 'src/backend/index.ts')],
    outfile: path.join(DIST_DIR, 'server.js'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: ['node22'],
    sourcemap: false,
    minify: false,
    alias: {
      '@sidelineos/plugin-sdk': SDK_SHIM_PATH,
    },
  });

  const [clientStat, serverStat] = await Promise.all([
    fs.stat(path.join(DIST_DIR, 'client.js')),
    fs.stat(path.join(DIST_DIR, 'server.js')),
  ]);

  console.log(
    `SidelineOS Plugin-Build abgeschlossen: dist/client.js (${clientStat.size} B), dist/server.js (${serverStat.size} B)`
  );
}

runBuild().catch((err) => {
  console.error('Plugin-Build fehlgeschlagen:', err);
  process.exitCode = 1;
});
