/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {pluginImageMediaTypes} from '@datavisool/sdk/plugin-package';
import {compilePlugin} from './plugin-project.mjs';

const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
const mime = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.map': 'application/json', '.json': 'application/json',
    '.css': 'text/css', ...pluginImageMediaTypes,
    '.woff2': 'font/woff2', '.wasm': 'application/wasm'};

export async function servePlugin(root, {port, origin}) {
    if (port !== undefined && (!/^\d+$/.test(port) || Number(port) > 65535)) throw new Error('无效的端口');
    if (origin) {
        const url = new URL(origin);
        if (!['http:', 'https:'].includes(url.protocol) || url.href !== url.origin + '/') throw new Error('--origin 需要应用的完整源地址');
        origin = url.origin;
    }
    const temp = await mkdtemp(path.join(tmpdir(), 'datavisool-plugin-'));
    const clients = new Set();
    const filesByBuild = new Map();
    let state = {state: 'building'};
    let watcher;
    const send = (res, data) => res.write('data: ' + JSON.stringify(data) + '\n\n');
    function notify(next) {
        state = next;
        for (const client of clients) send(client, state);
    }

    const server = createServer(async (req, res) => {
        try {
            const address = server.address();
            if (!address || !['127.0.0.1:', 'localhost:'].some(host => req.headers.host === host + address.port)) return res.writeHead(403).end();
            const requestOrigin = req.headers.origin;
            if (requestOrigin) {
                const caller = new URL(requestOrigin);
                if (!['https:', 'http:'].includes(caller.protocol) || !(loopback.has(caller.hostname) || caller.origin === origin)) {
                    return res.writeHead(403).end();
                }
                res.setHeader('Vary', 'Origin');
                res.setHeader('Access-Control-Allow-Origin', caller.origin);
                res.setHeader('Access-Control-Allow-Private-Network', 'true');
            }
            if (req.method === 'OPTIONS') return res.writeHead(204, {'Access-Control-Allow-Methods': 'GET, OPTIONS'}).end();
            if (req.method !== 'GET') return res.writeHead(405).end();
            res.setHeader('Cache-Control', 'no-store');
            const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
            if (pathname === '/') return res.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify(state));
            if (pathname === '/events') {
                res.writeHead(200, {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store'});
                clients.add(res);
                res.on('close', () => clients.delete(res));
                send(res, state);
                return;
            }
            const [, prefix, buildId, ...segments] = pathname.split('/');
            const file = decodeURIComponent(segments.join('/'));
            if (prefix !== 'builds' || !filesByBuild.get(buildId)?.has(file)) return res.writeHead(404).end();
            const body = await readFile(path.join(temp, buildId, file));
            res.writeHead(200, {'Content-Type': mime[path.extname(file).toLowerCase()] ?? 'application/octet-stream'}).end(body);
        } catch {
            if (!res.headersSent) res.writeHead(400);
            res.end();
        }
    });
    async function close() {
        process.off('SIGINT', close);
        process.off('SIGTERM', close);
        for (const client of clients) client.end();
        server.close();
        server.closeAllConnections?.();
        await watcher?.close();
        await rm(temp, {recursive: true, force: true});
    }
    try {
        const listen = portNumber => {
            const listening = once(server, 'listening');
            server.listen(portNumber, '127.0.0.1');
            return listening;
        };
        try {
            await listen(Number(port ?? 5173));
        } catch (error) {
            if (port !== undefined || error.code !== 'EADDRINUSE') throw error;
            await listen(0);
        }
        const address = 'http://127.0.0.1:' + server.address().port;
        watcher = await compilePlugin(root, {watch: true, outDir: path.join(temp, 'staging'),
            async publish(manifest, files) {
                const buildId = randomUUID();
                for (const [name, bytes] of files) {
                    const dest = path.join(temp, buildId, name);
                    await mkdir(path.dirname(dest), {recursive: true});
                    await writeFile(dest, bytes);
                }
                filesByBuild.set(buildId, new Set(files.keys()));
                const entry = manifest.entry.replace(/^\.\//, '').split('/').map(encodeURIComponent).join('/');
                notify({state: 'ready', buildId, manifest, entryUrl: '/builds/' + buildId + '/' + entry});
            },
        });
        watcher.on('event', event => {
            if (event.code === 'ERROR') notify({state: 'error', message: event.error.message});
        });
        process.once('SIGINT', close);
        process.once('SIGTERM', close);
        console.log('开发地址：' + address);
        console.log('在 DataVisool 的「设置 → 开发模式」中连接此地址。远端应用请用 --origin 指定 HTTPS 源。');
    } catch (error) {
        await close();
        throw error;
    }
}
