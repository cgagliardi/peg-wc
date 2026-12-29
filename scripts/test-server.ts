import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const HOST = '127.0.0.1';
const DEFAULT_PORT = 4173;
const MAX_FALLBACK_ATTEMPTS = 20;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

/**
 * Parses and validates a TCP port number from a CLI flag or environment variable.
 * Returns `undefined` when `raw` is absent or whitespace-only.
 */
export function parsePort(raw: string | undefined, source: string): number | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined;
  }

  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid port from ${source}: "${raw}" (expected 0-65535)`);
  }

  const port = Number(trimmed);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port from ${source}: "${raw}" (expected 0-65535)`);
  }

  return port;
}

/**
 * Resolves an explicit server port from CLI arguments (`--port <n>` or `--port=<n>`)
 * with fallback to the `PORT` environment variable.
 */
export function resolveCliPort(argv: readonly string[], envPort?: string): number | undefined {
  let cliRaw: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port') {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        throw new Error('Missing value for --port');
      }
      cliRaw = next;
      i += 1;
    } else if (arg !== undefined && arg.startsWith('--port=')) {
      const value = arg.slice('--port='.length);
      if (value === '') {
        throw new Error('Missing value for --port');
      }
      cliRaw = value;
    }
  }

  if (cliRaw !== undefined) {
    return parsePort(cliRaw, '--port');
  }

  return parsePort(envPort, 'PORT');
}

function listenOnce(server: http.Server, host: string, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (err: Error) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      const address = server.address();
      if (address && typeof address === 'object') {
        resolve(address.port);
      } else {
        resolve(port);
      }
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function listenWithFallback(
  server: http.Server,
  host: string,
  explicitPort?: number,
): Promise<number> {
  if (explicitPort !== undefined) {
    return listenOnce(server, host, explicitPort);
  }

  for (let offset = 0; offset <= MAX_FALLBACK_ATTEMPTS; offset += 1) {
    const candidate = DEFAULT_PORT + offset;
    try {
      return await listenOnce(server, host, candidate);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE' || offset === MAX_FALLBACK_ATTEMPTS) {
        throw err;
      }
    }
  }

  throw new Error(`Unable to bind to any port in range ${DEFAULT_PORT}-${DEFAULT_PORT + MAX_FALLBACK_ATTEMPTS}`);
}

function resolveWithin(baseDir: string, urlPath: string): string | null {
  const resolved = path.resolve(baseDir, `.${urlPath}`);
  if (resolved !== baseDir && !resolved.startsWith(`${baseDir}${path.sep}`)) {
    return null;
  }
  return resolved;
}

function createStaticServer(): http.Server {
  return http.createServer(async (req, res) => {
    const urlPath = (req.url ?? '/').split('?')[0] ?? '/';
    const decoded = decodeURIComponent(urlPath);
    if (decoded === '/docs' || decoded === '/docs/') {
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }

    const rootCandidate = resolveWithin(ROOT_DIR, decoded);
    if (rootCandidate === null) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const candidates: string[] = [];
    if (decoded === '/') {
      candidates.push(path.join(DOCS_DIR, 'index.html'));
    } else {
      const docsCandidate = resolveWithin(DOCS_DIR, decoded);
      if (docsCandidate !== null) {
        candidates.push(docsCandidate);
      }
      candidates.push(rootCandidate);
    }

    for (const candidate of candidates) {
      try {
        const content = await readFile(candidate);
        const ext = path.extname(candidate).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        res.end(content);
        return;
      } catch {
        // Try next candidate path.
      }
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  });
}

const isMain =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const explicitPort = resolveCliPort(process.argv.slice(2), process.env['PORT']);
  const server = createStaticServer();
  const actualPort = await listenWithFallback(server, HOST, explicitPort);

  if (explicitPort === undefined && actualPort !== DEFAULT_PORT) {
    console.log(
      `Static test server listening at http://${HOST}:${actualPort} (port ${DEFAULT_PORT} was in use)`,
    );
  } else {
    console.log(`Static test server listening at http://${HOST}:${actualPort}`);
  }
}
