/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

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
