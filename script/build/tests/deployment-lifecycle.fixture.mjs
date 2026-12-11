/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export async function setupRequest(port, endpoint, body) {
  const response = await fetch(`http://127.0.0.1:${port}/api/setup/${endpoint}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  return { code: response.status, status: await response.json() };
}

export async function initializeDeployment(port, database, adminPassword) {
  assert.equal((await setupRequest(port, 'status')).status.status, 'setup_required');
  assert.deepEqual(await setupRequest(port, 'database/test', database), { code: 200, status: { database: 'empty' } });
  assert.equal((await setupRequest(port, 'initialize', { database, adminPassword })).code, 202);
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const result = await setupRequest(port, 'status').catch(() => null);
    if (result?.status?.status === 'ready') return;
    assert.ok(!result?.status?.error, `初始化失败（${result?.status?.stage}）：${result?.status?.error}`);
    await delay(500);
  }
  assert.fail('初始化后未进入 ready 状态');
}

function safeText(value) {
  return String(value)
    .replace(/SmokeAdmin-[a-f0-9]+/g, '[redacted test credential]')
    .replace(/(["']?)(?:root_password|app_password|MYSQL_ROOT_PASSWORD|MYSQL_PASSWORD|DB_PASSWORD)\1\s*[:=]\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,}]+)/gi, '[redacted credential]')
    .replace(/database\.json[^\n]*/gi, '[redacted credentials file reference]');
}

export function command(program, args, { timeoutMs = 30_000, stream = false, env = process.env, cwd, stdin = 'ignore' } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { cwd, env, windowsHide: true, stdio: [stdin, 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 5000).unref();
    }, timeoutMs);
    child.stdout.on('data', chunk => {
      stdout += chunk.toString('utf8');
      if (stream) process.stdout.write(safeText(chunk.toString('utf8')));
    });
    child.stderr.on('data', chunk => {
      stderr += chunk.toString('utf8');
      if (stream) process.stderr.write(safeText(chunk.toString('utf8')));
    });
    child.on('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (timedOut) return reject(new Error(`${program} timed out after ${timeoutMs}ms`));
      if (code !== 0) {
        return reject(new Error(`${program} exited with ${code}\n${safeText(stderr.trim()).slice(-4000)}`));
      }
      resolve(stdout.trimEnd());
    });
  });
}

export function runBrowserLifecycle({ host = '127.0.0.1', port, phase, workspace, adminPassword, env = process.env }) {
  const appDir = path.join(REPO_DIR, 'datavisool-app');
  const playwrightCli = path.join(appDir, 'node_modules', '@playwright', 'test', 'cli.js');
  return command(process.execPath, [playwrightCli, 'test', 'deployment-lifecycle-backend.spec.ts',
    '--workers=1', '--reporter=line', '--output', path.join(workspace, 'browser', phase)], {
    cwd: appDir,
    timeoutMs: 150_000,
    stream: true,
    env: {...env, DATAVISOOL_E2E_APP_URL: `http://${host}:${port}`,
      DATAVISOOL_E2E_ALLOW_WRITES: 'disabled',
      DATAVISOOL_E2E_DEPLOYMENT_PHASE: phase === 'seed' ? 'seed' : 'verify',
      DATAVISOOL_E2E_DEPLOYMENT_FIXTURE: path.join(workspace, 'fixture.json'),
      DATAVISOOL_E2E_USERNAME: 'admin', DATAVISOOL_E2E_PASSWORD: adminPassword},
  });
}
