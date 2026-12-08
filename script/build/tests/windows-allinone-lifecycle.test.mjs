/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setEnv } from '../lib/common.mjs';
import { command, readMysqlServerGreeting, runBrowserLifecycle } from './allinone-smoke.mjs';

const priorPackage = process.env.DATAVISOOL_WINDOWS_PREVIOUS_PACKAGE;
const targetPackage = process.env.DATAVISOOL_WINDOWS_TARGET_PACKAGE;
const skip = process.platform !== 'win32' ? '需要 Windows 宿主机与本机 Docker Linux 容器引擎'
  : !priorPackage || !targetPackage ? '需要指定已解压的旧版和目标版单容器发布包' : false;
const deploymentEntry = fileURLToPath(new URL('../docker-allinone/deploy-allinone.mjs', import.meta.url));
const marker = path.join('data', 'config', 'clean-shutdown');

function metadata(root, file) {
  return fs.readFileSync(path.join(root, 'docker-allinone', file), 'utf8').trim();
}

async function takePorts(count) {
  const servers = [];
  try {
    for (let i = 0; i < count; i++) {
      const server = net.createServer();
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      servers.push(server);
    }
    return servers.map(server => server.address().port);
  } finally {
    await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
  }
}

test('Windows 发布包首次启动、修改端口重启、冷恢复和镜像升级保留应用数据', {skip, timeout: 1_800_000}, async t => {
  const oldImage = metadata(priorPackage, 'IMAGE');
  const newImage = metadata(targetPackage, 'IMAGE');
  const imagePattern = /^[a-z0-9][a-z0-9./:_-]*:[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
  assert.match(oldImage, imagePattern);
  assert.match(newImage, imagePattern);
  assert.notEqual(oldImage, newImage);
  assert.equal(metadata(priorPackage, 'PLATFORM'), metadata(targetPackage, 'PLATFORM'));

  const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'datavisool-allinone-smoke-')));
  const firstDir = path.join(workspace, '旧版部署 with spaces');
  const restoreDir = path.join(workspace, '恢复与升级 with spaces');
  const runId = randomUUID().replaceAll('-', '').slice(0, 12);
  const firstProject = `datavisool-win-${runId}`;
  const restoredProject = `${firstProject}-restore`;
  const adminPassword = `SmokeAdmin-${runId}a`;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(APP_|DB_|MYSQL_|DATAVISOOL_(IMAGE|PROJECT_NAME|ADMIN_PASSWORD)$|COMPOSE_)/i.test(key)));
  env.DATAVISOOL_LANG = 'en-US';
  const docker = (args, timeoutMs = 60_000) => command('docker', args, {env, timeoutMs});
  const launch = (...args) => command('cmd.exe', ['/d', '/c', 'deploy_windows.cmd', ...args], {
    cwd: firstDir, env, timeoutMs: 660_000,
  });
  const deploy = (action, args = []) => command(process.execPath, [deploymentEntry, action, '--dir', restoreDir, ...args], {
    env, timeoutMs: 660_000,
  });
  const configure = (dir, image, project, appPort, mysqlPort) => {
    setEnv(path.join(dir, '.env'), {
      DATAVISOOL_IMAGE: image,
      DATAVISOOL_PROJECT_NAME: project,
      APP_BIND_ADDRESS: '127.0.0.1',
      APP_PORT: String(appPort),
      MYSQL_BIND_ADDRESS: '127.0.0.1',
      MYSQL_PORT: String(mysqlPort),
      DB_NAME: `win_db_${runId}`,
      DB_USER: `win_user_${runId}`,
      DB_PASSWORD: `SmokeAdmin-${runId}b`,
    });
  };
  const findContainers = async project => (await docker(['ps', '-aq', '--filter', `label=com.docker.compose.project=${project}`]))
    .split(/\s+/).filter(Boolean);
  const inspect = async project => {
    const ids = await findContainers(project);
    assert.equal(ids.length, 1);
    return JSON.parse(await docker(['inspect', '--format', '{{json .}}', ids[0]]));
  };
  const checkBrowser = (port, phase) => runBrowserLifecycle({port, phase, workspace, adminPassword, env});
  let dockerAuthorized = false;
  t.after(async () => {
    if (dockerAuthorized) {
      for (const project of [firstProject, restoredProject]) {
        const ids = await findContainers(project);
        if (ids.length) await docker(['rm', '--force', ...ids]);
      }
    }
    fs.rmSync(workspace, {recursive: true, force: true, maxRetries: 4, retryDelay: 500});
  });

  for (const relative of [
    'deploy_windows.cmd', 'deploy_windows.ps1', 'docker-allinone/launch.ps1', 'docker-allinone/docker-compose.yml',
    'docker-allinone/.env.example', 'docker-allinone/IMAGE', 'docker-allinone/PLATFORM', 'docker-allinone/VERSION',
    'config/application.yml', 'image.tar',
  ]) {
    const destination = path.join(firstDir, relative);
    fs.mkdirSync(path.dirname(destination), {recursive: true});
    fs.copyFileSync(path.join(priorPackage, relative), destination, fs.constants.COPYFILE_FICLONE);
  }

  await assert.rejects(launch('--check'), /exited with [1-9]/);
  assert.equal(fs.existsSync(path.join(firstDir, '.env')), false);
  assert.equal(fs.existsSync(path.join(firstDir, 'data')), false);

  const [firstPort, firstMysqlPort, restartedPort, restoredPort, restoredMysqlPort] = await takePorts(5);
  fs.copyFileSync(path.join(firstDir, 'docker-allinone', '.env.example'), path.join(firstDir, '.env'));
  configure(firstDir, oldImage, firstProject, firstPort, firstMysqlPort);
  const appConfigFile = path.join(firstDir, 'config', 'application.yml');
  const applicationConfig = fs.readFileSync(appConfigFile, 'utf8');
  assert.match(applicationConfig, /^datavisool:[ \t]*\r?$/m);
  fs.writeFileSync(appConfigFile, applicationConfig.replace(
    /^datavisool:[ \t]*\r?$/m, `datavisool:\n  initial-admin-password: ${adminPassword}`,
  ));
  const originalEnv = fs.readFileSync(path.join(firstDir, '.env'));
  await launch('--check');
  assert.deepEqual(fs.readFileSync(path.join(firstDir, '.env')), originalEnv);
  assert.equal(fs.existsSync(path.join(firstDir, 'data')), false);
  dockerAuthorized = true;
  await launch('--wait-timeout', '600');
  assert.equal((await inspect(firstProject)).State.Health.Status, 'healthy');
  await readMysqlServerGreeting(firstMysqlPort);
  await checkBrowser(firstPort, 'seed');
  await launch('--status');

  setEnv(path.join(firstDir, '.env'), {APP_PORT: String(restartedPort)});
  await launch('--restart', '--wait-timeout', '600');
  await checkBrowser(restartedPort, 'windows-restart');
  await assert.rejects(fetch(`http://127.0.0.1:${firstPort}/login`, {signal: AbortSignal.timeout(3000)}));
  await launch('--stop');
  const stopped = await inspect(firstProject);
  assert.equal(stopped.State.Running, false);
  assert.equal(stopped.State.ExitCode, 0);
  assert.ok(fs.existsSync(path.join(firstDir, marker)));

  await docker(['image', 'load', '--input', path.join(targetPackage, 'image.tar')], 600_000);
  const target = JSON.parse(await docker(['image', 'inspect', '--format', '{{json .}}', newImage]));
  assert.notEqual(target.Id, stopped.Image);
  assert.equal(target.Config.Labels['io.datavisool.deployment'], 'allinone');
  assert.equal(target.Config.Labels['io.datavisool.mysql.base'], stopped.Config.Labels['io.datavisool.mysql.base']);

  await deploy('init', ['--image', oldImage]);
  fs.cpSync(path.join(firstDir, 'data'), path.join(restoreDir, 'data'), {recursive: true, force: false, errorOnExist: true});
  fs.cpSync(path.join(firstDir, 'config'), path.join(restoreDir, 'config'), {recursive: true});
  fs.copyFileSync(path.join(firstDir, '.env'), path.join(restoreDir, '.env'));
  configure(restoreDir, oldImage, restoredProject, restoredPort, restoredMysqlPort);
  await deploy('up');
  await checkBrowser(restoredPort, 'windows-restore');
  assert.equal((await inspect(restoredProject)).Image, stopped.Image);
  await deploy('upgrade', ['--image', newImage]);
  const upgraded = await inspect(restoredProject);
  assert.equal(upgraded.Image, target.Id);
  assert.equal(upgraded.State.Health.Status, 'healthy');
  await readMysqlServerGreeting(restoredMysqlPort);
  await checkBrowser(restoredPort, 'windows-upgrade');
  await deploy('stop');
});
