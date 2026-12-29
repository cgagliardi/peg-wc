import { cp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type Plugin } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SITE_DIR = path.join(ROOT_DIR, '_site');
const DOCS_JS_ENTRY = path.join(DOCS_DIR, 'docs.js');
const SITE_DOCS_JS = path.join(SITE_DIR, 'docs.js');

/** March 2023+ evergreen browser baseline. */
const BROWSER_TARGETS = ['chrome111', 'firefox113', 'safari16.4'];

/**
 * Resolves root-relative `/node_modules/...` imports from `docs/docs.js` so
 * Highlight.js bundles into `_site/docs.js` without changing local dev imports.
 */
const resolveRootNodeModulesPlugin: Plugin = {
  name: 'resolve-root-node-modules',
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /^\/node_modules\// }, (args) => ({
      path: path.join(ROOT_DIR, args.path.slice(1)),
    }));
  },
};

async function runBuildDocs(): Promise<void> {
  await rm(SITE_DIR, { recursive: true, force: true });

  await cp(DOCS_DIR, SITE_DIR, {
    recursive: true,
    filter: (src) => path.resolve(src) !== DOCS_JS_ENTRY,
  });

  await cp(DIST_DIR, path.join(SITE_DIR, 'dist'), {
    recursive: true,
    filter: (src) => !src.endsWith('.d.ts'),
  });

  await build({
    entryPoints: [DOCS_JS_ENTRY],
    outfile: SITE_DOCS_JS,
    bundle: true,
    format: 'esm',
    minify: true,
    target: BROWSER_TARGETS,
    plugins: [resolveRootNodeModulesPlugin],
  });

  const bundled = await readFile(SITE_DOCS_JS);
  console.log(`Built docs site at _site/ (_site/docs.js: ${bundled.length} B)`);
}

await runBuildDocs();
