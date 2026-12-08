/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {once} from 'node:events';
import {createServer, request as forwardHttp, type RequestListener} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import type {AddressInfo} from 'node:net';
import type {TLSSocket} from 'node:tls';
import {WebSocketServer, type WebSocket} from 'ws';

const loopback = '127.0.0.1';
export type LoopbackTls = {key: string; cert: string};

function portOf(address: AddressInfo | string | null) {
    if (address == null || typeof address === 'string') throw new Error('测试服务没有分配端口');
    return address.port;
}

export async function listenHttp(handler: RequestListener, tls?: LoopbackTls) {
    const server = tls ? createHttpsServer(tls, handler) : createServer(handler);
    const listening = once(server, 'listening');
    server.listen(0, loopback);
    await listening;
    return {
        server,
        origin: `${tls ? 'https' : 'http'}://${loopback}:${portOf(server.address())}`,
        async close() {
            const closed = new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
            server.closeAllConnections();
            await closed;
        },
    };
}

export async function serveLoopbackApp(backend: string, {
    tls, beforeResponse,
}: {tls?: LoopbackTls; beforeResponse?: (path: string) => Promise<void> | undefined} = {}) {
    if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(backend)) {
        throw new Error('测试代理需要本机隔离应用');
    }
    const target = new URL(backend);
    return listenHttp((incoming, outgoing) => {
        const path = incoming.url;
        if (!path?.startsWith('/') || path.startsWith('//')) {
            outgoing.writeHead(400).end();
            return;
        }
        const upstream = forwardHttp({
            hostname: target.hostname, port: target.port, path, method: incoming.method,
            headers: {...incoming.headers, host: target.host, 'x-forwarded-proto': tls ? 'https' : 'http',
                'x-forwarded-host': incoming.headers.host},
        }, response => {
            response.on('error', error => outgoing.destroy(error));
            const send = () => {
                if (outgoing.destroyed) {
                    response.destroy();
                    return;
                }
                outgoing.writeHead(response.statusCode ?? 502, response.headers);
                response.pipe(outgoing);
            };
            const delay = beforeResponse?.(path);
            if (delay) void delay.then(send, error => outgoing.destroy(error));
            else send();
        });
        upstream.on('error', error => {
            if (outgoing.headersSent) outgoing.destroy(error);
            else outgoing.writeHead(502).end();
        });
        outgoing.on('close', () => upstream.destroy());
        incoming.pipe(upstream);
    }, tls);
}

export async function listenWebSocket(protocol: string, tls?: LoopbackTls) {
    const http = await listenHttp((_request, response) => response.writeHead(404).end(), tls);
    const server = new WebSocketServer({
        server: http.server, path: '/readings',
        handleProtocols: protocols => protocols.has(protocol) ? protocol : false,
    });
    const connections: Array<{socket: WebSocket; sentByBrowser: string[]; origin?: string; encrypted: boolean; closed: boolean}> = [];
    server.on('connection', (socket, request) => {
        const record = {
            socket, sentByBrowser: [] as string[], origin: request.headers.origin,
            encrypted: (request.socket as TLSSocket).encrypted === true, closed: false,
        };
        connections.push(record);
        socket.on('message', message => record.sentByBrowser.push(message.toString()));
        socket.on('close', () => { record.closed = true; });
        socket.on('error', () => socket.terminate());
    });
    return {
        url: `${http.origin.replace(/^http/, 'ws')}/readings`,
        connections,
        async close() {
            try {
                for (const socket of server.clients) socket.terminate();
                await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
            } finally {
                await http.close();
            }
        },
    };
}
