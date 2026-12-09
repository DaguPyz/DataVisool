/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { writePrivate } from '../lib/common.mjs';
import { command, runBrowserLifecycle } from './deployment-lifecycle.fixture.mjs';
import { deploymentMysql, localDeploymentDocker } from './deployment-mysql.fixture.mjs';

const archive = process.env.DATAVISOOL_NATIVE_TEST_PACKAGE;
const jdk = process.env.DATAVISOOL_NATIVE_TEST_JAVA_HOME || process.env.JAVA_HOME;
const skip = !['darwin', 'linux'].includes(process.platform) ? '需要 macOS 或 Linux 的原生发布包入口'
  : !archive || !jdk ? '需要指定常规部署 ZIP 和 JDK 17' : false;

async function holdPort() {
  const listener = createServer((_request, response) => response.end('existing listener'));
  const listening = once(listener, 'listening');
  listener.listen(0, '127.0.0.1');
  await listening;
  return {
    port: listener.address().port,
    async close() {
      const closed = once(listener, 'close');
      listener.close();
      listener.closeAllConnections();
      await closed;
    },
  };
}

test('常规部署 ZIP 识别端口占用，正常启动和重启后保留应用数据', { skip, timeout: 900_000 }, async t => {
  const { docker, env } = await localDeploymentDocker();
  const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'datavisool-native-smoke-')));
  const appDir = path.join(workspace, '常规部署 with spaces');
  const runId = randomUUID().replaceAll('-', '').slice(0, 12);
  const db = `datavisool-native-e2e-${runId}-mysql`;
  const mysql = deploymentMysql(docker, runId, db);
  const adminPassword = `SmokeAdmin-${runId}web`;
  const cleanEnv = Object.fromEntries(Object.entries(env).filter(([key]) =>
    !/^(DATAVISOOL_|SPRING_|SERVER_|LOGGING_|JDK_JAVA_OPTIONS$|_JAVA_OPTIONS$)/i.test(key)));
  const launch = (args = [], extra = {}) => command('/bin/sh', [process.platform === 'darwin' ? 'deploy_macos.command' : 'deploy_linux.sh', ...args], {
    cwd: appDir, env: { ...cleanEnv, JAVA_HOME: path.resolve(jdk), DATAVISOOL_LANG: 'en-US', ...extra }, timeoutMs: 280_000, stream: true,
  });
  const configFile = path.join(appDir, 'config', 'application.yml');
  const pidFile = path.join(appDir, 'run', 'application.pid');
  const savedPid = () => fs.readFileSync(pidFile, 'utf8').trim();
  t.after(async () => {
    try {
      if (fs.existsSync(pidFile)) await launch(['--stop']);
    } finally {
      await mysql.close();
    }
    fs.rmSync(workspace, { recursive: true, force: true });
  });

  fs.mkdirSync(appDir);
  await command('unzip', ['-q', path.resolve(archive), '-d', appDir], { timeoutMs: 60_000 });
  const config = fs.readFileSync(configFile, 'utf8');
  await assert.rejects(launch(['--check'], { JAVA_HOME: path.join(workspace, 'missing-jdk') }), /Java is not executable/);
  await assert.rejects(launch(['--check']), /Required configuration is missing:[\s\S]*url \(database name\)/);
  assert.equal(fs.readFileSync(configFile, 'utf8'), config);
  assert.equal(fs.existsSync(path.join(appDir, 'run')), false);

  await mysql.start(['--publish', '127.0.0.1::3306']);
  await mysql.waitForReady();
  const mysqlPort = await mysql.publishedPort();
  const configure = port => writePrivate(configFile, config
    .replace(/^  port: 8080\s*$/m, `  port: ${port}\n  address: 127.0.0.1`)
    .replace(/^      url: jdbc:mysql:\/\/127\.0\.0\.1:3306\/\?/m, `      url: jdbc:mysql://127.0.0.1:${mysqlPort}/${mysql.database}?`)
    .replace(/^      username:[ \t]*$/m, `      username: ${mysql.user}`)
    .replace(/^      password:[ \t]*$/m, `      password: ${mysql.password}`));

  const busy = await holdPort();
  try {
    configure(busy.port);
    const before = fs.readFileSync(configFile);
    await launch(['--check']);
    assert.ok(before.equals(fs.readFileSync(configFile)), '--check 修改了应用配置');
    await assert.rejects(launch([], { DATAVISOOL_ADMIN_PASSWORD: adminPassword }), new RegExp(`Port ${busy.port} cannot be bound`));
    assert.equal(await (await fetch(`http://127.0.0.1:${busy.port}`, { signal: AbortSignal.timeout(3000) })).text(), 'existing listener');
    assert.equal(fs.existsSync(pidFile), false);
    assert.equal(await mysql.query('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()'), '0');
  } finally {
    await busy.close();
  }

  configure(0);
  const ready = await launch([], { DATAVISOOL_ADMIN_PASSWORD: adminPassword });
  const address = /Application is ready at http:\/\/localhost:(\d+)\//.exec(ready);
  assert.ok(address, '启动器应报告系统实际分配的端口');
  const firstPort = Number(address[1]);
  assert.ok(firstPort > 0);
  const firstPid = savedPid();
  assert.match(firstPid, /^\d+$/);
  assert.ok((await launch(['--status'])).includes(`PID: ${firstPid}`));
  await launch();
  assert.equal(savedPid(), firstPid);
  await runBrowserLifecycle({ port: firstPort, phase: 'seed', workspace, adminPassword, env });

  const spare = await holdPort();
  const secondPort = spare.port;
  await spare.close();
  configure(secondPort);
  await launch(['--restart']);
  assert.notEqual(savedPid(), firstPid);
  await assert.rejects(fetch(`http://127.0.0.1:${firstPort}/login`, { signal: AbortSignal.timeout(3000) }), /fetch failed/);
  await runBrowserLifecycle({ port: secondPort, phase: 'native-restart', workspace, adminPassword, env });
  await launch(['--stop']);
  assert.equal(fs.existsSync(pidFile), false);
  await assert.rejects(launch(['--status']), /exited with 3/);
  assert.equal(await mysql.query('SELECT 1'), '1');
});
