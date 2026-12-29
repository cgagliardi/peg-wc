import { execFileSync } from 'node:child_process';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build, transform, type Plugin } from 'esbuild';
import { DEFAULT_THEME } from '../src/themes/presets.ts';
import { RADIX_HEADER, buildPresetCss, generateThemes } from './generate-themes.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const COMPONENTS_DIR = path.join(SRC_DIR, 'components');

/** March 2023+ evergreen browser baseline. */
const BROWSER_TARGETS = ['chrome111', 'firefox113', 'safari16.4'];

/**
 * Inlines component `.css` imports as minified strings so shadow roots can
 * share a single parsed `CSSStyleSheet` per component class.
 */
const inlineMinifiedCssPlugin: Plugin = {
  name: 'inline-minified-css',
  setup(pluginBuild) {
    pluginBuild.onLoad({ filter: /\.css$/ }, async (args) => {
      const source = await readFile(args.path, 'utf8');
      const { code } = await transform(source, {
        loader: 'css',
        minify: true,
        target: BROWSER_TARGETS,
      });
      return {
        contents: `export default ${JSON.stringify(code.trim())};`,
        loader: 'js',
      };
    });
  },
};

async function discoverComponentEntries(): Promise<Record<string, string>> {
  const entries: Record<string, string> = {
    index: path.join(SRC_DIR, 'index.ts'),
  };

  let dirs: string[];
  try {
    dirs = await readdir(COMPONENTS_DIR);
  } catch {
    return entries;
  }

  for (const name of dirs) {
    const entryFile = path.join(COMPONENTS_DIR, name, `peg-${name}.ts`);
    try {
      await readFile(entryFile);
      entries[name] = entryFile;
    } catch {
      // Ignore directories that do not yet contain a component entrypoint.
    }
  }

  return entries;
}

async function buildBaseThemeCss(): Promise<void> {
  const baseCssPath = path.join(SRC_DIR, 'themes', 'base.css');
  const source = await readFile(baseCssPath, 'utf8');
  const combined = `${source}\n${buildPresetCss(DEFAULT_THEME)}`;
  const { code } = await transform(combined, {
    loader: 'css',
    minify: true,
    target: BROWSER_TARGETS,
  });
  await writeFile(path.join(DIST_DIR, 'theme.css'), `${RADIX_HEADER}${code}`, 'utf8');
}

function emitDeclarations(): void {
  const tscBin = path.join(ROOT_DIR, 'node_modules', '.bin', 'tsc');
  execFileSync(tscBin, ['-p', path.join(ROOT_DIR, 'tsconfig.build.json')], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
  });
}

async function emitSubpathDeclarationBarrels(entryPoints: Record<string, string>): Promise<void> {
  for (const name of Object.keys(entryPoints)) {
    if (name === 'index') {
      continue;
    }
    const barrel = `export * from './components/${name}/peg-${name}.js';\n`;
    await writeFile(path.join(DIST_DIR, `${name}.d.ts`), barrel, 'utf8');
  }
}

async function collectFiles(dir: string): Promise<string[]> {
  const results: string[] = [];
  const items = await readdir(dir, { withFileTypes: true });
  for (const item of items) {
    const fullPath = path.join(dir, item.name);
    if (item.isDirectory()) {
      results.push(...(await collectFiles(fullPath)));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

async function printSizeReport(): Promise<void> {
  const files = (await collectFiles(DIST_DIR))
    .filter((f) => f.endsWith('.js') || f.endsWith('.mjs') || f.endsWith('.css'))
    .sort();

  console.log('\nBuild output sizes:');
  for (const file of files) {
    const content = await readFile(file);
    const gzipped = gzipSync(content);
    const rel = path.relative(ROOT_DIR, file);
    console.log(
      `  ${rel.padEnd(32)} ${String(content.length).padStart(7)} B  (${gzipped.length} B gzip)`,
    );
  }
}

async function runBuild(): Promise<void> {
  await rm(DIST_DIR, { recursive: true, force: true });

  const entryPoints = await discoverComponentEntries();

  // Subpath ESM bundles with code splitting for shared base code.
  await build({
    entryPoints,
    outdir: DIST_DIR,
    bundle: true,
    format: 'esm',
    splitting: true,
    outExtension: { '.js': '.mjs' },
    chunkNames: 'chunks/[name]-[hash]',
    minify: true,
    target: BROWSER_TARGETS,
    plugins: [inlineMinifiedCssPlugin],
  });

  // Standalone single-file ES module bundle for `<script type="module" src="peg-wc.mjs">`.
  await build({
    entryPoints: [path.join(SRC_DIR, 'index.ts')],
    outfile: path.join(DIST_DIR, 'peg-wc.mjs'),
    bundle: true,
    format: 'esm',
    splitting: false,
    minify: true,
    target: BROWSER_TARGETS,
    plugins: [inlineMinifiedCssPlugin],
  });

  // Classic blocking script bundles for `<script src="peg-wc.js">` and à la carte `<name>.js`.
  const classicTargets: Array<{ entry: string; outfile: string }> = [
    { entry: path.join(SRC_DIR, 'index.ts'), outfile: path.join(DIST_DIR, 'peg-wc.js') },
    ...Object.entries(entryPoints)
      .filter(([name]) => name !== 'index')
      .map(([name, entry]) => ({ entry, outfile: path.join(DIST_DIR, `${name}.js`) })),
  ];
  await Promise.all(
    classicTargets.map(({ entry, outfile }) =>
      build({
        entryPoints: [entry],
        outfile,
        bundle: true,
        format: 'iife',
        splitting: false,
        minify: true,
        target: BROWSER_TARGETS,
        plugins: [inlineMinifiedCssPlugin],
      }),
    ),
  );

  await buildBaseThemeCss();
  await generateThemes();
  emitDeclarations();
  await emitSubpathDeclarationBarrels(entryPoints);
  await printSizeReport();
}

await runBuild();
