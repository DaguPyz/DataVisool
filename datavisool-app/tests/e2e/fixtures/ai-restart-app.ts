/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {closeSync, openSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {isAbsolute, join} from 'node:path';
import {expect} from '@playwright/test';

export async function startAiRestartApp(jar: string, logFile: string) {
    const database = process.env.DATAVISOOL_TEST_MYSQL_DATABASE ?? '';
    const resourceRoot = process.env.DATAVISOOL_TEST_RESOURCE_ROOT ?? '';
    const appUrl = process.env.DATAVISOOL_E2E_APP_URL ?? '';
    const port = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(appUrl)?.[1];
    const dbPort = process.env.DATAVISOOL_TEST_MYSQL_PORT ?? '';
    const dbPassword = process.env.DATAVISOOL_TEST_MYSQL_PASSWORD;
    const javaHome = process.env.JAVA_HOME ?? '';
    const adminPassword = process.env.DATAVISOOL_E2E_PASSWORD;
    if (!/^datavisool_dock_test_toolbar_ai_restart_[a-z0-9]+$/.test(database)
        || !/^\/private\/tmp\/datavisool-toolbar-local-ai-restart-[a-z0-9]+$/.test(resourceRoot)
        || appUrl !== process.env.DATAVISOOL_SERVER_DEV_TARGET || !port || Number(port) > 65535
        || !/^[1-9]\d{0,4}$/.test(dbPort) || Number(dbPort) > 65535
        || !dbPassword || !adminPassword || !isAbsolute(jar) || !isAbsolute(javaHome)) {
        throw new Error('AI 进程重启用例需要独立测试库、资源目录、环回端口、绝对 JAR 路径和 JAVA_HOME');
    }
    const srcEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
        !/^(DATAVISOOL_|SPRING_|SERVER_|DB_|LOGGING_|JAVA_TOOL_OPTIONS$|JDK_JAVA_OPTIONS$|_JAVA_OPTIONS$)/i.test(name)));
    const log = openSync(logFile, 'wx', 0o600);
    const app = (() => {
        try {
            return spawn(join(javaHome, 'bin', 'java'), [
                '-jar', jar, '--server.address=127.0.0.1', `--server.port=${port}`,
                `--datavisool.resource-path.root=${resourceRoot}`,
            ], {
                cwd: resourceRoot, stdio: ['ignore', log, log],
                env: {
                    ...srcEnv, SPRING_PROFILES_ACTIVE: 'prod', DATAVISOOL_ADMIN_PASSWORD: adminPassword,
                    DATAVISOOL_COMPONENT_DOCS_ROOT: process.env.DATAVISOOL_COMPONENT_DOCS_ROOT,
                    DB_URL: `jdbc:mysql://127.0.0.1:${dbPort}/${database}?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`,
                    DB_USER: process.env.DATAVISOOL_TEST_MYSQL_USER || 'root', DB_PASSWORD: dbPassword,
                },
            });
        } finally {
            closeSync(log);
        }
    })();
    const forceStop = () => {
        if (app.pid && app.exitCode === null && app.signalCode === null) app.kill('SIGKILL');
    };
    process.once('exit', forceStop);
    app.once('exit', () => process.off('exit', forceStop));
    let spawnError: Error | undefined;
    app.on('error', error => {
        spawnError = error;
        if (!app.pid) process.off('exit', forceStop);
    });

    async function stop(signal: NodeJS.Signals = 'SIGTERM') {
        if (!app.pid || app.exitCode !== null || app.signalCode !== null) return app.signalCode;
        const ended = once(app, 'exit', {signal: AbortSignal.timeout(12_000)});
        app.kill(signal);
        try {
            const [, exitSignal] = await ended;
            return exitSignal as NodeJS.Signals | null;
        } catch (error) {
            forceStop();
            throw error;
        }
    }

    try {
        await expect.poll(async () => {
            const output = await readFile(logFile, 'utf8');
            if (spawnError || app.exitCode !== null || app.signalCode !== null) {
                throw new Error(`AI 测试服务未能启动，日志 ${logFile}`, {cause: spawnError});
            }
            return output.includes('Started DatavisoolServerApplication');
        }, {message: `等待 AI 测试服务启动，日志 ${logFile}`, timeout: 45_000}).toBe(true);
    } catch (error) {
        await stop('SIGKILL');
        throw error;
    }
    return {pid: app.pid!, stop};
}
