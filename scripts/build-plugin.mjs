import { compile, optimize } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const FRONTEND_DIR = path.join(ROOT_DIR, 'src/frontend');
const PLUGIN_CSS_ENTRY = path.join(FRONTEND_DIR, 'plugin.css');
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

/**
 * Scoped alle Regeln im `@layer utilities`-Block auf `[data-sl-plugin="<id>"]`,
 * damit ein nachträglich geladenes Plugin-Stylesheet niemals Kaskaden-Konflikte
 * mit SidelineOS-Core oder anderen Plugins auslöst (z. B. Responsive-Overrides).
 */
function scopeUtilitiesLayer(css, pluginId) {
  const marker = '@layer utilities {';
  const startIdx = css.indexOf(marker);
  if (startIdx === -1) return css;

  let depth = 0;
  let endIdx = -1;
  for (let i = startIdx + marker.length - 1; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) return css;

  const inner = css.slice(startIdx + marker.length, endIdx);
  return (
    css.slice(0, startIdx) +
    `@layer utilities {\n  [data-sl-plugin="${pluginId}"] {${inner}}\n}` +
    css.slice(endIdx + 1)
  );
}

async function buildClientCss(pluginId) {
  const entryCss = await fs.readFile(PLUGIN_CSS_ENTRY, 'utf8');
  const compiler = await compile(entryCss, {
    base: FRONTEND_DIR,
    onDependency: () => {},
  });
  const scanner = new Scanner({
    sources: [{ base: FRONTEND_DIR, pattern: '**/*', negated: false }],
  });
  const candidates = scanner.scan();
  const rawCss = compiler.build(candidates);
  const scopedCss = scopeUtilitiesLayer(rawCss, pluginId);
  const { code } = optimize(scopedCss, { minify: true });

  // Sicherheitsprüfungen gegen Core-Theme-Verfälschung
  if (code.includes('@layer base{') || code.includes('@layer base {')) {
    throw new Error('dist/client.css darf kein @layer base (Tailwind Preflight) enthalten.');
  }
  if (/--sl-(bg|text|border|accent)[a-z-]*\s*:/.test(code)) {
    throw new Error('dist/client.css darf keine :root --sl-* Theme-Variablen überschreiben.');
  }

  return code;
}

async function runBuild() {
  const manifest = JSON.parse(await fs.readFile(path.join(ROOT_DIR, 'plugin.json'), 'utf8'));

  if (cleanDist) {
    await fs.rm(DIST_DIR, { recursive: true, force: true });
  }
  await fs.mkdir(DIST_DIR, { recursive: true });

  // 1. Frontend-Bundle für Browser-ImportMap (dist/client.js)
  await build({
    entryPoints: [path.join(FRONTEND_DIR, 'index.tsx')],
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

  // 2. Scoped Frontend-Stylesheet (dist/client.css) — wird vom Core automatisch geladen
  const clientCss = await buildClientCss(manifest.id);
  await fs.writeFile(path.join(DIST_DIR, 'client.css'), clientCss, 'utf8');

  // 3. Backend-Bundle für Node.js PluginRuntimeLoader (dist/server.js)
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

  const [clientStat, cssStat, serverStat] = await Promise.all([
    fs.stat(path.join(DIST_DIR, 'client.js')),
    fs.stat(path.join(DIST_DIR, 'client.css')),
    fs.stat(path.join(DIST_DIR, 'server.js')),
  ]);

  console.log(
    `SidelineOS Plugin-Build abgeschlossen: dist/client.js (${clientStat.size} B), dist/client.css (${cssStat.size} B), dist/server.js (${serverStat.size} B)`
  );
}

runBuild().catch((err) => {
  console.error('Plugin-Build fehlgeschlagen:', err);
  process.exitCode = 1;
});
