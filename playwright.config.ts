import { defineConfig, devices } from '@playwright/test';

// Keep E2E ports disjoint from `npm run dev`'s fallback range (4173-4193).
const WORKTREE_PORT_BASE = 4200;
const WORKTREE_PORT_SPAN = 700;

function resolveServerPort(): number {
  const envPort = process.env['PORT'];
  if (envPort !== undefined && envPort.trim() !== '') {
    const trimmed = envPort.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(`Invalid PORT value: "${envPort}" (expected 1-65535)`);
    }
    const port = Number(trimmed);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`Invalid PORT value: "${envPort}" (expected 1-65535)`);
    }
    return port;
  }

  // Deterministic 32-bit FNV-1a hash of cwd so main and worker processes pick the same per-worktree port.
  const cwd = process.cwd();
  let hash = 2166136261;
  for (let i = 0; i < cwd.length; i += 1) {
    hash ^= cwd.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return WORKTREE_PORT_BASE + ((hash >>> 0) % WORKTREE_PORT_SPAN);
}

const PORT = resolveServerPort();
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  reporter: 'list',
  webServer: {
    command: `node scripts/test-server.ts --port ${PORT}`,
    url: `${BASE_URL}/tests/e2e/fixtures/button.html`,
    reuseExistingServer: false,
  },
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
