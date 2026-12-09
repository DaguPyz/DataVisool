/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { command } from './deployment-lifecycle.fixture.mjs';

export const mysqlTestImage = 'mysql:8.0';

export async function localDeploymentDocker() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(APP_|DB_|MYSQL_|DATAVISOOL_(IMAGE|PROJECT_NAME|ADMIN_PASSWORD)$|COMPOSE_|JAVA_TOOL_OPTIONS$)/i.test(key)));
  env.DATAVISOOL_LANG = 'en-US';
  const docker = (args, timeoutMs = 60_000) => command('docker', args, { env, timeoutMs });
  const endpoint = env.DOCKER_HOST && !env.DOCKER_CONTEXT ? env.DOCKER_HOST
    : await docker(['context', 'inspect', ...(env.DOCKER_CONTEXT ? [env.DOCKER_CONTEXT] : []), '--format', '{{.Endpoints.docker.Host}}']);
  assert.match(endpoint, /^unix:\/\/\//, '发布包实跑需要本机 Docker Unix 套接字');
  const engine = (await docker(['info', '--format', '{{.OSType}}/{{.Architecture}}']))
    .replace('x86_64', 'amd64').replace('aarch64', 'arm64');
  assert.match(engine, /^linux\/(amd64|arm64)$/);
  await docker(['image', 'inspect', '--format', '{{.Id}}', mysqlTestImage]);
  return { docker, engine, env };
}

export function deploymentMysql(docker, runId, name, database = `e2e_db_${runId}`) {
  const user = `e2e_user_${runId}`;
  const password = `SmokeAdmin-${runId}mysql`;
  const label = `io.datavisool.e2e.database=${runId}`;
  const query = sql => docker(['exec', name, 'sh', '-ec',
    'MYSQL_PWD="$MYSQL_PASSWORD" mysql --protocol=TCP -h127.0.0.1 -u"$MYSQL_USER" "$MYSQL_DATABASE" -BN -e "$1"',
    'mysql-test', sql], 10_000);

  return {
    database, user, password, query,
    async publishedPort() {
      const binding = /^127\.0\.0\.1:([1-9]\d*)$/.exec(await docker(['port', name, '3306/tcp']));
      assert.ok(binding, 'MySQL 测试端口必须映射到本机环回地址');
      return Number(binding[1]);
    },
    async start(networkArgs) {
      await docker(['run', '--detach', '--pull=never', '--name', name, '--label', label, ...networkArgs,
        '--env', `MYSQL_ROOT_PASSWORD=SmokeAdmin-${runId}root`, '--env', `MYSQL_DATABASE=${database}`,
        '--env', `MYSQL_USER=${user}`, '--env', `MYSQL_PASSWORD=${password}`, mysqlTestImage]);
    },
    async waitForReady() {
      const deadline = Date.now() + 120_000;
      let lastError;
      while (Date.now() < deadline) {
        try {
          if (await query('SELECT 1') === '1') return;
        } catch (error) {
          lastError = error;
        }
        await delay(1000);
      }
      throw new Error('独立的 MySQL 测试库未在 120 秒内接受查询', { cause: lastError });
    },
    async close() {
      const id = await docker(['ps', '-aq', '--filter', `label=${label}`]);
      if (id) await docker(['rm', '--force', '--volumes', id]);
    },
  };
}
