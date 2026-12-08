/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {chromium, expect, test as base, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import type {TLSSocket} from 'node:tls';
import {connectAsync, type MqttClient} from 'mqtt';
import {backWithinDocument, login, publishProject, releaseUrl, setup} from './editor-dock/support';
import {editSavedProject, reading, readingProject} from './fixtures/live-data-project';
import {listenHttp, listenWebSocket, serveLoopbackApp, type LoopbackTls} from './fixtures/local-transports';
import {loopbackCertificate} from './fixtures/loopback-https';
import {startMosquitto} from './fixtures/mosquitto-broker';
import {blueprintEvents, communicationBlueprint} from './fixtures/transport-blueprint';

setup();

const backend = process.env.DATAVISOOL_SERVER_DEV_TARGET || '';
const test = base.extend<{secureApp: {origin: string; author: Page; visitor: Page; service: LoopbackTls}}>({
    secureApp: async ({headless}, use) => {
        const [site, service] = await Promise.all([loopbackCertificate(), loopbackCertificate()]);
        const proxy = await serveLoopbackApp(backend, {tls: site});
        try {
            const browser = await chromium.launch({
                headless,
                channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || 'chromium',
                args: [`--ignore-certificate-errors-spki-list=${site.spki},${service.spki}`],
            });
            try {
                const [author, visitor] = await Promise.all([browser.newPage({baseURL: proxy.origin, locale: 'zh-CN'}),
                    browser.newPage({baseURL: proxy.origin, locale: 'zh-CN'})]);
                await use({origin: proxy.origin, author, visitor, service});
            } finally {
                await browser.close();
            }
        } finally {
            await proxy.close();
        }
    },
});

test.skip(process.env.DATAVISOOL_E2E_TLS !== '1', '需要显式启用本机 HTTPS 和 WSS 测试');
test.skip(({browserName}) => browserName !== 'chromium', '当前测试在独立 Chromium 中配置临时证书公钥');

async function openSecureRelease(page: Page, id: string, origin: string) {
    const response = await page.goto(releaseUrl(id));
    expect(response?.ok()).toBe(true);
    expect(await page.evaluate(() => ({origin: location.origin, secure: isSecureContext}))).toEqual({origin, secure: true});
}

test('HTTPS 发布页通过密码验证后才建立 WSS，断线重连后退出会关闭连接', async ({secureApp}) => {
    const {origin, author, visitor, service} = secureApp;
    const protocol = 'datavisool.readings.secure';
    const socketServer = await listenWebSocket(protocol, service);
    try {
        const headers = await login(author);
        // The browser pins test certificates. The Playwright API client seeds the project through the isolated backend.
        await editSavedProject(author, headers, readingProject({sourceType: 'webSocket', webSocket: {
            url: socketServer.url, protocols: protocol, filter: 'text => JSON.parse(text).reading',
        }}), backend);
        const password = 'Fixture-Wss-Release-28';
        const release = await publishProject(author, {increment: true, password});
        await openSecureRelease(visitor, release, origin);
        await expect(visitor.getByText('密码校验', {exact: true})).toBeVisible();
        const output = reading(visitor);
        await expect(output).toHaveCount(0);
        expect(socketServer.connections).toHaveLength(0);

        const input = visitor.getByPlaceholder('请修输入密码');
        const confirm = visitor.getByRole('button', {name: '确认', exact: true});
        await input.fill('Fixture-Wss-Wrong-28');
        const denied = visitor.waitForResponse(response => new URL(response.url()).pathname === '/api/release/getReleaseData');
        await confirm.click();
        expect(await (await denied).json()).toMatchObject({data: null});
        await expect(confirm).toBeVisible();
        await expect(output).toHaveCount(0);
        expect(socketServer.connections).toHaveLength(0);

        await input.fill(password);
        await confirm.click();
        await expect.poll(() => socketServer.connections.length).toBe(1);
        const [first] = socketServer.connections;
        expect(first).toMatchObject({origin, encrypted: true});
        expect(first.socket.protocol).toBe(protocol);
        first.socket.send('{"reading":"WSS 首次读数"}');
        await expect(output.getByText('WSS 首次读数', {exact: true})).toBeVisible();

        first.socket.terminate();
        await expect(output.getByText('数据加载失败...')).toBeVisible();
        await expect.poll(() => socketServer.connections.length, {timeout: 12_000}).toBe(2);
        const restored = socketServer.connections[1];
        expect(restored).toMatchObject({origin, encrypted: true});
        restored.socket.send('{"reading":"WSS 恢复读数"}');
        await expect(output.getByText('WSS 恢复读数', {exact: true})).toBeVisible();
        await expect(output.getByText('数据加载失败...')).toHaveCount(0);

        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect.poll(() => restored.closed).toBe(true);
    } finally {
        await socketServer.close();
    }
});

test('HTTPS 发布页通过 MQTT over WSS 接收 QoS 1 消息，Broker 重启后重新订阅', async ({secureApp}, info) => {
    test.skip(process.env.DATAVISOOL_E2E_MQTT_DOCKER !== '1', '需要本机 Docker 中的 Mosquitto 测试镜像');
    const {origin, author, visitor, service} = secureApp;
    const broker = await startMosquitto(undefined, service);
    const clientId = `datavisool-secure-${randomUUID().slice(0, 8)}`;
    const topic = `datavisool/tls/${clientId}/flow`;
    const subscriptions = async () => (await broker.logs()).split(/\r?\n/)
        .filter(line => line.endsWith(` ${clientId} 1 ${topic}`)).length;
    const send = async (value: string) => {
        const peer = await connectAsync(broker.tcpUrl, {
            ca: service.cert, rejectUnauthorized: true, protocolVersion: 5, reconnectPeriod: 0, connectTimeout: 5000,
        });
        try {
            await peer.publishAsync(topic, JSON.stringify({reading: value}), {qos: 1});
        } finally {
            await peer.endAsync(true);
        }
    };
    try {
        const headers = await login(author);
        await editSavedProject(author, headers, readingProject({sourceType: 'mqtt', mqtt: {
            host: 'wss://127.0.0.1', port: broker.websocketPort, path: '/mqtt', clientId, protocolVersion: 5,
            topics: topic, reconnectPeriod: 250, qos: 1, filter: 'packet => JSON.parse(packet.message).reading',
        }}), backend);
        const release = await publishProject(author);
        const wss = visitor.waitForEvent('websocket', {predicate: socket => socket.url() === `wss://127.0.0.1:${broker.websocketPort}/mqtt`});
        await openSecureRelease(visitor, release, origin);
        await wss;
        await expect.poll(subscriptions, {timeout: 12_000}).toBe(1);
        expect(await broker.logs()).toContain(`as ${clientId} (p5`);
        await send('MQTT WSS 首次读数');
        const output = reading(visitor);
        await expect(output.getByText('MQTT WSS 首次读数', {exact: true})).toBeVisible();

        await broker.restart();
        await expect.poll(subscriptions, {timeout: 16_000}).toBe(2);
        await send('MQTT WSS 恢复读数');
        await expect(output.getByText('MQTT WSS 恢复读数', {exact: true})).toBeVisible();
        await expect.poll(async () => (await broker.logs()).split(/\r?\n/)
            .filter(line => line.includes(`Received PUBACK from ${clientId}`)).length).toBeGreaterThanOrEqual(2);
        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect.poll(() => broker.logs()).toContain(`Received DISCONNECT from ${clientId}`);
    } finally {
        try { await info.attach('Mosquitto TLS 通信记录', {contentType: 'text/plain', body: await broker.logs()}); }
        finally { await broker.close(); }
    }
});

test('HTTPS 蓝图 MQTT 重复订阅后每条实际消息只触发一次接收节点', async ({secureApp}, info) => {
    test.skip(process.env.DATAVISOOL_E2E_MQTT_DOCKER !== '1', '需要本机 Docker 中的 Mosquitto 测试镜像');
    const {origin, author, visitor, service} = secureApp;
    const broker = await startMosquitto(undefined, service);
    const clientId = `datavisool-bp-tls-${randomUUID().slice(0, 8)}`;
    const topic = `${clientId}/reading`;
    let peer: MqttClient | undefined;
    try {
        const headers = await login(author);
        await editSavedProject(author, headers, communicationBlueprint('mq', 'BPMqttNode', {
            host: 'wss://127.0.0.1', port: broker.websocketPort, path: '/mqtt', clientId, protocolVersion: 5,
            topics: topic, qos: 1, filter: 'packet => JSON.parse(packet.message).reading',
        }, [
            ['open-connection:click:1', 'mq:subscribe:0'], ['mq:message:1', 'track-message:execute:0'],
        ]), backend);
        const release = await publishProject(author);
        await openSecureRelease(visitor, release, origin);
        const subscribe = visitor.getByRole('button', {name: '建立测试连接'});
        await subscribe.click();
        await expect.poll(() => broker.logs()).toContain(`Sending SUBACK to ${clientId}`);

        peer = await connectAsync(broker.tcpUrl, {
            ca: service.cert, rejectUnauthorized: true, protocolVersion: 5, reconnectPeriod: 0, connectTimeout: 5000,
        });
        await peer.publishAsync(topic, '{"reading":"首次订阅读数"}', {qos: 1});
        await expect.poll(() => blueprintEvents(visitor)).toEqual([['message', '首次订阅读数']]);

        await subscribe.click();
        await peer.publishAsync(topic, '{"reading":"重复订阅读数"}', {qos: 1});
        await peer.publishAsync(topic, '{"reading":"最后一条读数"}', {qos: 1});
        await expect.poll(() => blueprintEvents(visitor)).toContainEqual(['message', '最后一条读数']);
        const events = await blueprintEvents(visitor);
        const delivered = (await broker.logs()).split(/\r?\n/).filter(line => line.includes(`Sending PUBLISH to ${clientId} `));
        expect(delivered).toHaveLength(3);
        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect.poll(() => broker.logs()).toContain(`Received DISCONNECT from ${clientId}`);

        expect(events).toEqual([['message', '首次订阅读数'], ['message', '重复订阅读数'], ['message', '最后一条读数']]);
    } finally {
        try { await info.attach('蓝图 MQTT TLS 订阅和投递记录', {contentType: 'text/plain', body: await broker.logs()}); }
        finally {
            try { await peer?.endAsync(true); } finally { await broker.close(); }
        }
    }
});

test('发布页拒绝未受信任的 HTTPS 数据接口，覆盖发布后原链接从已配置证书的接口读取数据', async ({secureApp}) => {
    const {origin, author, visitor, service} = secureApp;
    const untrustedCertificate = await loopbackCertificate();
    const calls: Array<{encrypted: boolean; origin?: string}> = [];
    let untrustedRequests = 0;
    const untrusted = await listenHttp((_request, response) => {
        untrustedRequests++;
        response.writeHead(200).end();
    }, untrustedCertificate);
    try {
        const trusted = await listenHttp((request, response) => {
            calls.push({encrypted: (request.socket as TLSSocket).encrypted === true, origin: request.headers.origin});
            response.writeHead(200, {'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin})
                .end('{"reading":"HTTPS 接口读数"}');
        }, service);
        try {
            const snapshot = (url: string) => readingProject({sourceType: 'api', apiData: {
                url, method: 'get', filter: 'data => data.reading',
            }});
            const headers = await login(author);
            const untrustedUrl = `${untrusted.origin}/readings`;
            const project = await editSavedProject(author, headers, snapshot(untrustedUrl), backend);
            const release = await publishProject(author);
            const failed = visitor.waitForEvent('requestfailed', {predicate: request => request.url() === untrustedUrl});
            await openSecureRelease(visitor, release, origin);
            expect((await failed).failure()?.errorText).toBe('net::ERR_CERT_AUTHORITY_INVALID');
            const output = reading(visitor);
            await expect(output.getByText('数据加载失败...')).toBeVisible();
            expect(untrustedRequests).toBe(0);

            const updated = await author.request.post(`${backend}/api/project/update`, {headers, data: {
                id: project, dataJson: JSON.stringify(snapshot(`${trusted.origin}/readings`)),
            }});
            expect(await updated.json()).toMatchObject({code: 200, data: true});
            await author.reload();
            expect(await publishProject(author)).toBe(release);
            await visitor.reload();
            await expect(output.getByText('HTTPS 接口读数', {exact: true})).toBeVisible();
            await expect(output.getByText('数据加载失败...')).toHaveCount(0);
            expect(calls).toContainEqual({encrypted: true, origin});
            expect(untrustedRequests).toBe(0);
        } finally {
            await trusted.close();
        }
    } finally {
        await untrusted.close();
    }
});
