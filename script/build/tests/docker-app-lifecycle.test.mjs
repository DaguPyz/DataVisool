/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { containerOwner, setEnv, validateImage, writePrivate } from '../lib/common.mjs';
import { command, initializeDeployment, runBrowserLifecycle, setupRequest } from './deployment-lifecycle.fixture.mjs';
import { deploymentMysql, localDeploymentDocker } from './deployment-mysql.fixture.mjs';

const packageDir = process.env.DATAVISOOL_DOCKER_APP_PACKAGE;
const skip = !['darwin', 'linux'].includes(process.platform) ? '需要 macOS 或 Linux 的真实发布包入口'
  : !packageDir ? '需要指定已解压的 Docker app 发布包' : false;

async function availablePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', resolve);
  });
  const { port } = socket.address();
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

test('Docker app 发布包修正外部数据库连接后启动，改端口重建并保留项目和发布链接', { skip, timeout: 1_200_000 }, async t => {
  const image = fs.readFileSync(path.join(packageDir, 'docker-app', 'IMAGE'), 'utf8').trim();
  validateImage(image);
  const platform = fs.readFileSync(path.join(packageDir, 'docker-app', 'PLATFORM'), 'utf8').trim();
  const { docker, engine, env } = await localDeploymentDocker();
  assert.equal(engine, platform);

  const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'datavisool-docker-app-smoke-')));
  const appDir = path.join(workspace, '独立数据库部署 with spaces');
  const runId = randomUUID().replaceAll('-', '').slice(0, 12);
  const project = `datavisool-app-e2e-${runId}`;
  const network = `${project}_default`;
  const db = `${project}-mysql`;
  const mysql = deploymentMysql(docker, runId, db);
  const adminPassword = `SmokeAdmin-${runId}web`;
  const launch = (...args) => command('/bin/sh', [process.platform === 'darwin' ? 'deploy_macos.command' : 'deploy_linux.sh', ...args], {
    cwd: appDir, env, timeoutMs: 380_000, stream: true,
  });
  const appContainers = async () => (await docker(['ps', '-aq', '--filter', `label=com.docker.compose.project=${project}`,
    '--filter', 'label=com.docker.compose.service=app'])).split(/\s+/).filter(Boolean);
  const appState = async () => {
    const ids = await appContainers();
    assert.equal(ids.length, 1);
    const state = JSON.parse(await docker(['inspect', '--format', '{{json .}}', ids[0]]));
    assert.equal(state.Config.Labels['com.docker.compose.project.working_dir'], appDir);
    assert.equal(state.Config.Image, image);
    return state;
  };
  const imageId = () => docker(['image', 'ls', '--no-trunc', '--quiet', '--filter', `reference=${image}`]);
  let networkId;
  t.after(async () => {
    if (networkId) {
      try {
        const appIds = await appContainers();
        if (appIds.length) await docker(['rm', '--force', ...appIds]);
      } finally {
        await mysql.close();
      }
      await docker(['network', 'rm', networkId]);
    }
    fs.rmSync(workspace, { recursive: true, force: true });
  });

  for (const relative of ['deploy_linux.sh', 'deploy_macos.command', 'docker-app/launch.sh', 'docker-app/.env.example',
    'docker-app/docker-compose.yml', 'docker-app/IMAGE', 'docker-app/PLATFORM', 'docker-app/VERSION', 'config/application.yml', 'image.tar']) {
    const destination = path.join(appDir, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(packageDir, relative), destination, fs.constants.COPYFILE_FICLONE);
  }

  const envFile = path.join(appDir, '.env');
  const configFile = path.join(appDir, 'config', 'application.yml');
  const initialImage = await imageId();
  await assert.rejects(launch('--check'), /\.env is missing/i);
  assert.equal(fs.existsSync(envFile), false);
  assert.equal(fs.existsSync(path.join(appDir, 'run')), false);
  assert.equal(await imageId(), initialImage);

  const firstPort = await availablePort();
  fs.copyFileSync(path.join(appDir, 'docker-app', '.env.example'), envFile);
  const { uid, gid } = containerOwner();
  setEnv(envFile, { DATAVISOOL_IMAGE: image, DATAVISOOL_PROJECT_NAME: project, APP_BIND_ADDRESS: '127.0.0.1',
    APP_PORT: String(firstPort), APP_UID: uid, APP_GID: gid,
    DB_PASSWORD: `SmokeAdmin-${runId}wrong` });
  const config = fs.readFileSync(configFile, 'utf8');
  for (const name of ['resource', 'logs']) {
    const directory = path.join(appDir, name);
    fs.mkdirSync(directory);
    if (process.getuid() === 0) fs.chownSync(directory, uid, gid);
  }
  const before = fs.readFileSync(envFile);
  await launch('--check');
  assert.ok(fs.readFileSync(envFile).equals(before), '--check 修改了环境文件');
  assert.equal(fs.existsSync(path.join(appDir, 'run')), false);
  assert.deepEqual(await appContainers(), []);
  assert.equal(await imageId(), initialImage);

  networkId = await docker(['network', 'create', '--label', `com.docker.compose.project=${project}`,
    '--label', 'com.docker.compose.network=default', network]);
  await mysql.start(['--network', network, '--network-alias', 'lifecycle-db']);
  await mysql.waitForReady();
  const tables = 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()';
  assert.equal(await mysql.query(tables), '0');

  await launch('--wait-timeout', '180');
  const database = { type: 'mysql', host: 'lifecycle-db', port: 3306, database: mysql.database,
    username: mysql.user, password: '${DB_PASSWORD}' };
  assert.equal((await setupRequest(firstPort, 'status')).status.status, 'setup_required');
  assert.equal((await setupRequest(firstPort, 'database/test', database)).status.error, 'database_access_denied');
  assert.equal(await mysql.query(tables), '0');
  assert.equal(fs.readFileSync(configFile, 'utf8'), config);
  assert.ok(await imageId(), '实际启动应从发布包加载镜像或复用已有同标签镜像');

  setEnv(envFile, { DB_PASSWORD: mysql.password });
  await launch('--restart', '--wait-timeout', '300');
  const started = await appState();
  assert.equal(started.State.Health.Status, 'healthy');
  assert.equal(started.Image, await imageId());
  await initializeDeployment(firstPort, database, adminPassword);
  const initialized = fs.readFileSync(configFile, 'utf8');
  assert.ok(initialized.includes('${DB_PASSWORD}'));
  assert.ok(!initialized.includes(mysql.password));
  assert.deepEqual(fs.readdirSync(path.dirname(configFile)), ['application.yml']);
  assert.ok(Number(await mysql.query(tables)) > 0, '应用应在指定的外部 MySQL 库初始化表');
  await runBrowserLifecycle({ port: firstPort, phase: 'seed', workspace, adminPassword, env });
  const { imageUrl } = JSON.parse(fs.readFileSync(path.join(workspace, 'fixture.json'), 'utf8'));
  const imageFile = path.join(appDir, 'resource', 'static', 'images', path.basename(imageUrl));
  const originalImage = fs.readFileSync(imageFile);
  assert.ok(originalImage.length > 0);
  await launch('--status');

  const newPort = await availablePort();
  setEnv(envFile, { APP_PORT: String(newPort) });
  await launch('--restart', '--wait-timeout', '300');
  const restarted = await appState();
  assert.notEqual(restarted.Id, started.Id);
  assert.equal(restarted.State.Health.Status, 'healthy');
  assert.equal((await setupRequest(newPort, 'status')).status.status, 'ready');
  assert.equal(fs.readFileSync(configFile, 'utf8'), initialized);
  await assert.rejects(fetch(`http://127.0.0.1:${firstPort}/login`, { signal: AbortSignal.timeout(3000) }), /fetch failed/);
  await runBrowserLifecycle({ port: newPort, phase: 'docker-app-recreate', workspace, adminPassword, env });
  assert.ok(fs.readFileSync(imageFile).equals(originalImage), '上传图片内容在宿主机挂载上发生变化');

  await docker(['restart', '--time', '20', db], 90_000);
  await mysql.waitForReady();
  await runBrowserLifecycle({ port: newPort, phase: 'docker-app-mysql-reconnect', workspace, adminPassword, env });
  assert.equal((await appState()).State.StartedAt, restarted.State.StartedAt);

  const composeFile = path.join(appDir, 'docker-app', 'docker-compose.yml');
  const legacyCompose = fs.readFileSync(composeFile, 'utf8')
    .replace('        source: ./config\n        target: /config\n',
      '        source: ./config/application.yml\n        target: /config/application.yml\n        read_only: true\n');
  const legacyConfig = initialized.replace(/^datavisool\.setup\.enabled: true\n/m, '')
    .replace(/^      url: .*$/m, () => '      url: "jdbc:mysql://${DB_HOST}:${DB_PORT:3306}/${DB_NAME}?serverTimezone=GMT%2B8"')
    .replace(/^      username: .*$/m, () => '      username: ${DB_USER}');
  fs.writeFileSync(composeFile, legacyCompose);
  writePrivate(configFile, legacyConfig);
  if (process.getuid() === 0) fs.chownSync(configFile, uid, gid);
  setEnv(envFile, { DB_HOST: 'lifecycle-db', DB_PORT: '3306', DB_NAME: mysql.database, DB_USER: mysql.user });
  await launch('--restart', '--wait-timeout', '300');
  assert.equal((await setupRequest(newPort, 'status')).status.status, 'ready');
  assert.equal(fs.readFileSync(configFile, 'utf8'), legacyConfig);
  assert.ok((await appState()).Mounts.some(mount => mount.Destination === '/config/application.yml' && !mount.RW));
  await runBrowserLifecycle({ port: newPort, phase: 'docker-app-legacy-config', workspace, adminPassword, env });

  await launch('--stop');
  assert.equal((await appState()).State.Running, false);
  assert.equal(await mysql.query('SELECT 1'), '1');
});
