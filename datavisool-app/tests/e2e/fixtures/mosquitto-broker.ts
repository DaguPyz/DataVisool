/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp, realpath, rm, writeFile} from 'node:fs/promises';
import {createServer, type AddressInfo} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import type {LoopbackTls} from './local-transports';

const run = promisify(execFile);
export const mosquittoImage = 'eclipse-mosquitto:2.0.22';

const config = `
persistence false
log_dest stdout
log_type all
connection_messages true
`.trimStart();

async function reservePortPair() {
    const sockets = [createServer(), createServer()];
    try {
        await Promise.all(sockets.map(socket => {
            const listening = once(socket, 'listening');
            socket.listen(0, '127.0.0.1');
            return listening;
        }));
        return sockets.map(socket => (socket.address() as AddressInfo).port);
    } finally {
        await Promise.all(sockets.map(socket => new Promise<void>(resolve => socket.close(() => resolve()))));
    }
}

export async function startMosquitto(credentials?: {username: string; password: string}, tls?: LoopbackTls) {
    const directory = await realpath(await mkdtemp(path.join(tmpdir(), 'datavisool-mqtt-e2e-')));
    const name = `datavisool-mqtt-e2e-${randomUUID().slice(0, 12)}`;
    const configFile = path.join(directory, 'mosquitto.conf');
    const passwordFile = path.join(directory, 'users');
    const docker = (args: string[]) => run('docker', args, {encoding: 'utf8', timeout: 35_000});
    const remove = async () => {
        try {
            await docker(['rm', '--force', '--volumes', name]);
        } catch (error) {
            if (!String(error).includes('No such container')) throw error;
        }
    };
    const close = async () => {
        try {
            await remove();
        } finally {
            await rm(directory, {recursive: true, force: true});
        }
    };
    try {
        const mounts = [];
        if (credentials) {
            const {stdout} = await docker([
                'run', '--rm', '--pull=never', '--network', 'none', '--entrypoint', 'sh', mosquittoImage, '-ec',
                'mosquitto_passwd -c -b /tmp/test-users "$1" "$2" && cat /tmp/test-users',
                'test-users', credentials.username, credentials.password,
            ]);
            await writeFile(passwordFile, stdout, {mode: 0o644});
            mounts.push('--mount', `type=bind,source=${passwordFile},target=/fixture-mosquitto-users,readonly`);
        }
        const certificateSettings = tls ? 'certfile /fixture-mosquitto-cert.pem\nkeyfile /fixture-mosquitto-key.pem\n' : '';
        if (tls) {
            for (const [filename, contents] of [['cert.pem', tls.cert], ['key.pem', tls.key]]) {
                const file = path.join(directory, filename);
                // Docker runs the broker as its own user. The parent directory is private to the test runner.
                await writeFile(file, contents, {mode: 0o644});
                mounts.push('--mount', `type=bind,source=${file},target=/fixture-mosquitto-${filename},readonly`);
            }
        }
        const auth = credentials ? 'allow_anonymous false\npassword_file /fixture-mosquitto-users\n' : 'allow_anonymous true\n';
        const listeners = `\nlistener 1883\nprotocol mqtt\n${certificateSettings}\nlistener 9001\nprotocol websockets\n${certificateSettings}`;
        await writeFile(configFile, auth + config + listeners, {mode: 0o644});
        // Fix the allocated host ports for this run so restarting Docker keeps the client's endpoint reachable.
        for (let attempt = 0; ; attempt++) {
            const [tcpPort, websocketPort] = await reservePortPair();
            try {
                await docker([
                    'run', '--detach', '--pull=never', '--name', name,
                    '--publish', `127.0.0.1:${tcpPort}:1883`, '--publish', `127.0.0.1:${websocketPort}:9001`,
                    '--mount', `type=bind,source=${configFile},target=/fixture-mosquitto.conf,readonly`,
                    ...mounts,
                    '--entrypoint', 'mosquitto', mosquittoImage, '-c', '/fixture-mosquitto.conf',
                ]);
            } catch (error) {
                if (attempt >= 2 || !/port is already allocated|address already in use/i.test(String(error))) throw error;
                await remove();
                continue;
            }
            return {
                tcpUrl: `${tls ? 'mqtts' : 'mqtt'}://127.0.0.1:${tcpPort}`, websocketPort, close,
                async restart() {
                    await docker(['restart', '--time', '0', name]);
                },
                async logs() {
                    const {stdout, stderr} = await docker(['logs', name]);
                    return `${stdout}\n${stderr}`;
                },
            };
        }
    } catch (error) {
        await close();
        throw error;
    }
}
