/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setEnv, validateImage, writePrivate } from '../lib/common.mjs';
import { command, runBrowserLifecycle } from './deployment-lifecycle.fixture.mjs';
import { deploymentMysql, localDeploymentDocker } from './deployment-mysql.fixture.mjs';

const previousImage = process.env.DATAVISOOL_DOCKER_APP_PREVIOUS_IMAGE;
const targetImage = process.env.DATAVISOOL_DOCKER_APP_TARGET_IMAGE;
const skip = !['darwin', 'linux'].includes(process.platform) ? '需要本机 Unix Docker 引擎和 MySQL 客户端'
  : !previousImage || !targetImage ? '需要指定已加载的旧版和目标 Docker app 镜像' : false;
const deployEntry = fileURLToPath(new URL('../docker-app/deploy-app.mjs', import.meta.url));
const pluginMigrationId = '2026.12.5.1';
const migrationHistory = 'SELECT id, success FROM migration_history ORDER BY id';
const tableCount = 'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()';
const pluginTableCount = `${tableCount} AND table_name='app_plugin_installation'`;
const pluginMigrationState = `SELECT success FROM migration_history WHERE id='${pluginMigrationId}'`;

function deployment(docker, env, workspace, name, database) {
  const runId = randomUUID().replaceAll('-', '').slice(0, 12);
  const project = `datavisool-app-backup-e2e-${runId}`;
  const network = `${project}_default`;
  const directory = path.join(workspace, name);
  const mysql = deploymentMysql(docker, runId, `${project}-mysql`, database);
  const deploy = (action, ...args) => command(process.execPath, [action === 'init' ? deployEntry : path.join(directory, 'deploy.mjs'),
    action, '--dir', directory, ...args], {
    env, timeoutMs: 360_000, stream: true,
  });
  const appIds = async () => (await docker(['ps', '-aq', '--filter', `label=com.docker.compose.project=${project}`,
    '--filter', 'label=com.docker.compose.service=app'])).split(/\s+/).filter(Boolean);
  let networkId;
  return {
    runId, directory, mysql, deploy,
    configure(image) {
      setEnv(path.join(directory, '.env'), { DATAVISOOL_IMAGE: image, DATAVISOOL_PROJECT_NAME: project,
        APP_BIND_ADDRESS: '127.0.0.1', APP_PORT: '0', DB_HOST: 'lifecycle-db', DB_PORT: '3306',
        DB_NAME: mysql.database, DB_USER: mysql.user, DB_PASSWORD: mysql.password });
    },
    async startDatabase() {
      networkId = await docker(['network', 'create', '--label', `com.docker.compose.project=${project}`,
        '--label', 'com.docker.compose.network=default', network]);
      await mysql.start(['--network', network, '--network-alias', 'lifecycle-db', '--publish', '127.0.0.1::3306']);
      await mysql.waitForReady();
      assert.equal(await mysql.query(tableCount), '0');
    },
    async state() {
      const ids = await appIds();
      assert.equal(ids.length, 1);
      const state = JSON.parse(await docker(['inspect', '--format', '{{json .}}', ids[0]]));
      assert.equal(state.Config.Labels['com.docker.compose.project.working_dir'], directory);
      return state;
    },
    async close() {
      if (!networkId) return;
      try {
        const ids = await appIds();
        if (ids.length) await docker(['rm', '--force', ...ids]);
      } finally {
        await mysql.close();
      }
      await docker(['network', 'rm', networkId]);
    },
  };
}

function appPort(container) {
  assert.equal(container.State.Health.Status, 'healthy');
  const [binding] = container.NetworkSettings.Ports['8080/tcp'];
  assert.equal(binding.HostIp, '127.0.0.1');
  assert.match(binding.HostPort, /^[1-9]\d*$/);
  return Number(binding.HostPort);
}

function onlyBackup(directory) {
  const backups = fs.readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isDirectory());
  assert.equal(backups.length, 1);
  return path.join(directory, backups[0].name);
}

function writeClient(file, mysql, port, password = mysql.password) {
  writePrivate(file, `[client]\nprotocol=tcp\nhost=127.0.0.1\nport=${port}\nuser=${mysql.user}\npassword=${password}\n`);
}

test('Docker app 冷备恢复到空库，插件表迁移失败后可回到旧版并重新升级', { skip, timeout: 1_200_000 }, async t => {
  validateImage(previousImage);
  validateImage(targetImage);
  const { docker, engine, env: dockerEnv } = await localDeploymentDocker();
  const env = { ...dockerEnv, DATAVISOOL_E2E_DEPLOYMENT_PLUGIN: '0' };
  await command('mysqldump', ['--version'], { env });
  await command('mysql', ['--version'], { env });
  const inspect = tag => docker(['image', 'inspect', '--format', '{{.Id}} {{.Os}}/{{.Architecture}}', tag]);
  const [[priorId, priorPlatform], [targetId, targetPlatform]] = await Promise.all([previousImage, targetImage].map(async tag =>
    (await inspect(tag)).split(' ')));
  assert.equal(priorPlatform, engine);
  assert.equal(targetPlatform, engine);
  assert.notEqual(priorId, targetId, '需要两个不同构建的应用镜像');

  const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'datavisool-docker-app-smoke-')));
  const source = deployment(docker, env, workspace, '升级前 with spaces');
  const recovered = deployment(docker, env, workspace, '恢复与重试 with spaces', source.mysql.database);
  const adminPassword = `SmokeAdmin-${source.runId}web`;
  const wrong = `SmokeAdmin-${source.runId}wrong`;
  t.after(async () => {
    const cleanup = await Promise.allSettled([recovered.close(), source.close()]);
    const failures = cleanup.filter(result => result.status === 'rejected').map(result => result.reason);
    if (failures.length) throw new AggregateError(failures, `清理备份测试环境失败，临时目录仍在 ${workspace}`);
    fs.rmSync(workspace, { recursive: true, force: true });
  });

  await source.deploy('init', '--image', previousImage);
  source.configure(previousImage);
  const configFile = path.join(source.directory, 'config', 'application.yml');
  const config = fs.readFileSync(configFile, 'utf8');
  assert.match(config, /^datavisool:[ \t]*\r?$/m);
  writePrivate(configFile, config.replace(/^datavisool:[ \t]*\r?$/m, `datavisool:\n  initial-admin-password: ${adminPassword}`));
  await source.startDatabase();
  const sourceServer = await source.mysql.query('SELECT @@server_uuid');
  assert.match(sourceServer, /^[0-9a-f-]{36}$/);
  await source.deploy('up');
  const runningSource = await source.state();
  assert.equal(runningSource.Image, priorId);
  await runBrowserLifecycle({ port: appPort(runningSource), workspace, adminPassword, phase: 'seed', env });
  const fixture = JSON.parse(fs.readFileSync(path.join(workspace, 'fixture.json'), 'utf8'));
  assert.match(fixture.projectId, /^\d+$/);
  const asset = path.posix.join('resource', 'static', 'images', path.basename(fixture.imageUrl));
  const originalImage = fs.readFileSync(path.join(source.directory, asset));
  const originalHistory = await source.mysql.query(migrationHistory);
  assert.ok(originalHistory.length > 0);
  assert.equal(await source.mysql.query(pluginTableCount), '0', '旧镜像需早于应用插件安装记录迁移');
  assert.equal(await source.mysql.query(pluginMigrationState), '');

  const goodClient = path.join(workspace, 'source.cnf');
  const badClient = path.join(workspace, 'wrong.cnf');
  const mysqlPort = await source.mysql.publishedPort();
  writeClient(goodClient, source.mysql, mysqlPort);
  writeClient(badClient, source.mysql, mysqlPort, wrong);
  const backupRoot = path.join(workspace, 'backups');
  const partialRoot = path.join(workspace, 'failed-backups');
  const backup = (directory, client) => source.deploy('backup', '--backup-dir', directory, '--mysql-config', client, '--database', source.mysql.database);
  await assert.rejects(backup(backupRoot, goodClient), /请先 stop 应用/);
  assert.equal(fs.existsSync(backupRoot), false);

  await source.deploy('stop');
  assert.equal((await source.state()).State.Running, false);
  writePrivate(configFile, config);
  await assert.rejects(backup(partialRoot, badClient), /Access denied for user/i);
  assert.equal(fs.existsSync(path.join(onlyBackup(partialRoot), 'COMPLETE')), false);
  await backup(backupRoot, goodClient);
  const artifact = onlyBackup(backupRoot);
  assert.match(fs.readFileSync(path.join(artifact, 'COMPLETE'), 'utf8'), new RegExp(`^database=${source.mysql.database}$`, 'm'));
  assert.equal(fs.readFileSync(path.join(artifact, 'image.txt'), 'utf8').trim(), previousImage);
  const dumpedSql = path.join(artifact, 'database.sql');
  assert.ok(fs.statSync(dumpedSql).size > 0);
  const files = path.join(artifact, 'files.tar.gz');
  const entries = (await command('tar', ['-tzf', files], { env })).split(/\r?\n/);
  for (const entry of ['.env', 'config/application.yml', 'docker-compose.yml', asset]) assert.ok(entries.includes(entry), entry);

  // This existing table conflicts with the new image's real CREATE TABLE migration.
  await source.mysql.query('CREATE TABLE app_plugin_installation (id INT PRIMARY KEY)');
  await source.mysql.query('INSERT INTO app_plugin_installation VALUES (1)');
  fs.writeFileSync(path.join(source.directory, 'resource', 'after-backup.txt'), 'created after snapshot');
  await assert.rejects(source.deploy('upgrade', '--image', targetImage, '--wait-timeout', '25'), /数据库不会自动回滚/);
  const failed = await source.state();
  assert.equal(failed.Image, targetId);
  assert.notEqual(failed.State.Health?.Status, 'healthy');
  assert.ok((await docker(['logs', '--tail', '120', failed.Id])).includes(`V${pluginMigrationId}__app_plugin_installation.sql`), '升级必须实际进入插件表迁移');
  assert.equal(fs.readFileSync(path.join(source.directory, 'previous-image.txt'), 'utf8').trim(), previousImage);
  assert.equal(await source.mysql.query(pluginMigrationState), '0');
  const retainedHistory = (await source.mysql.query(migrationHistory)).split(/\r?\n/).filter(row => row !== `${pluginMigrationId}\t0`);
  assert.deepEqual(retainedHistory, originalHistory.split(/\r?\n/));
  assert.equal(await source.mysql.query('SELECT id FROM app_plugin_installation'), '1');
  assert.equal(await source.mysql.query(`SELECT id FROM project WHERE id=${fixture.projectId}`), fixture.projectId);
  assert.ok(fs.readFileSync(path.join(source.directory, asset)).equals(originalImage));
  await source.deploy('stop');

  await recovered.deploy('init', '--image', previousImage);
  await recovered.startDatabase();
  assert.notEqual(await recovered.mysql.query('SELECT @@server_uuid'), sourceServer);
  assert.deepEqual(fs.readdirSync(path.join(recovered.directory, 'resource')), []);
  await command('tar', ['-xzf', files, '-C', recovered.directory], { env });
  recovered.configure(previousImage);
  const restoreClient = path.join(workspace, 'restore.cnf');
  const restorePort = await recovered.mysql.publishedPort();
  writeClient(restoreClient, recovered.mysql, restorePort);
  const input = fs.openSync(dumpedSql, 'r');
  try {
    await command('mysql', [`--defaults-extra-file=${restoreClient}`, '--binary-mode', '--protocol=tcp', '--host=127.0.0.1',
      `--port=${restorePort}`, `--user=${recovered.mysql.user}`], { env, stdin: input, timeoutMs: 90_000 });
  } finally {
    fs.closeSync(input);
  }

  assert.equal(await recovered.mysql.query(migrationHistory), originalHistory);
  assert.equal(await recovered.mysql.query(pluginTableCount), '0');
  assert.equal(fs.existsSync(path.join(recovered.directory, 'resource', 'after-backup.txt')), false);
  assert.ok(fs.readFileSync(path.join(recovered.directory, asset)).equals(originalImage));
  await recovered.deploy('up');
  const rolledBack = await recovered.state();
  assert.equal(rolledBack.Image, priorId);
  await runBrowserLifecycle({ port: appPort(rolledBack), workspace, adminPassword, phase: 'docker-app-rollback', env });

  await recovered.deploy('upgrade', '--image', targetImage);
  const upgraded = await recovered.state();
  assert.equal(upgraded.Image, targetId);
  assert.notEqual(upgraded.Id, rolledBack.Id);
  assert.equal(await recovered.mysql.query(pluginMigrationState), '1');
  assert.equal(await recovered.mysql.query(pluginTableCount), '1');
  const upgradedHistory = (await recovered.mysql.query(migrationHistory)).split(/\r?\n/);
  for (const row of originalHistory.split(/\r?\n/)) assert.ok(upgradedHistory.includes(row), `升级后应保留迁移记录 ${row}`);
  t.diagnostic(`迁移记录数 ${originalHistory.split(/\r?\n/).length} → ${upgradedHistory.length}`);
  await runBrowserLifecycle({ port: appPort(upgraded), workspace, adminPassword, phase: 'docker-app-upgrade-retry', env });

  assert.equal(await recovered.mysql.query('SELECT COUNT(*) FROM app_plugin_installation'), '0');
  const pluginWorkspace = fs.mkdtempSync(path.join(workspace, 'datavisool-docker-app-smoke-plugins-'));
  const pluginEnv = { ...env, DATAVISOOL_E2E_DEPLOYMENT_PLUGIN: '1' };
  await runBrowserLifecycle({ port: appPort(upgraded), workspace: pluginWorkspace, adminPassword, phase: 'seed', env: pluginEnv });
  assert.equal(await recovered.mysql.query('SELECT COUNT(*) FROM app_plugin_installation'), '1');
  await recovered.deploy('stop');
  assert.equal((await recovered.state()).State.Running, false);
});
