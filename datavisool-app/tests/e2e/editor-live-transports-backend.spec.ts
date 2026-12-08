/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test as base, type BrowserContext, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import type {ServerResponse} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {connectAsync, type MqttClient} from 'mqtt';
import {backWithinDocument, login, open, publishProject, releaseUrl, setup} from './editor-dock/support';
import {editSavedProject, reading, readingProject} from './fixtures/live-data-project';
import {listenHttp, listenWebSocket} from './fixtures/local-transports';
import {startMosquitto} from './fixtures/mosquitto-broker';
import {blueprintEvents, communicationBlueprint, connectionButton} from './fixtures/transport-blueprint';

setup();

const test = base.extend<{anonymous: BrowserContext}>({
    anonymous: async ({browser, baseURL}, use) => {
        const context = await browser.newContext({baseURL});
        try { await use(context); } finally { await context.close(); }
    },
});

const viewSurface = '.datavisool-project-view';
const wireProtocol = 'datavisool.readings.v2';

async function previewProject(page: Page) {
    const popup = page.waitForEvent('popup');
    await open(page, '预览项目');
    const preview = await popup;
    await expect(preview.locator(viewSurface)).toBeVisible();
    return preview;
}

test('真实 WebSocket 协商子协议，预览和发布接收读数，断线重连后退出会关闭连接', async ({page, anonymous, baseURL}) => {
    const socketServer = await listenWebSocket(wireProtocol);
    try {
        const headers = await login(page);
        await editSavedProject(page, headers, readingProject({
            sourceType: 'webSocket',
            webSocket: {url: socketServer.url, protocols: `datavisool.readings.v1, ${wireProtocol}`, filter: 'text => JSON.parse(text).reading'},
        }));
        await expect(reading(page, '#designer-ds-content')).toBeAttached();
        expect(socketServer.connections).toHaveLength(0);

        const preview = await previewProject(page);
        await expect.poll(() => socketServer.connections.length).toBe(1);
        const [previewWire] = socketServer.connections;
        expect(previewWire.socket.protocol).toBe(wireProtocol);
        expect(previewWire.origin).toBe(new URL(baseURL!).origin);
        previewWire.socket.send('{"reading":"预览实时读数"}');
        await expect(reading(preview, viewSurface).getByText('预览实时读数', {exact: true})).toBeVisible();
        await preview.close();
        await expect.poll(() => previewWire.closed).toBe(true);

        const published = await publishProject(page, {increment: true});
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(published));
        await expect.poll(() => socketServer.connections.length).toBe(2);
        const first = socketServer.connections[1];
        expect(first.socket.protocol).toBe(wireProtocol);
        first.socket.send('{"reading":', {fin: false});
        first.socket.send('"发布首条读数"}', {fin: true});
        const output = reading(visitor);
        await expect(output.getByText('发布首条读数', {exact: true})).toBeVisible();
        first.socket.terminate();
        await expect(output.getByText('数据加载失败...')).toBeVisible();
        await expect.poll(() => socketServer.connections.length, {timeout: 12_000}).toBe(3);
        const reconnected = socketServer.connections[2];
        reconnected.socket.send('{"reading":"恢复后的读数"}');
        await expect(output.getByText('恢复后的读数', {exact: true})).toBeVisible();
        await expect(output.getByText('数据加载失败...')).toHaveCount(0);

        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect(output).toHaveCount(0);
        await expect.poll(() => reconnected.closed).toBe(true);
        await delay(3300);
        expect(socketServer.connections).toHaveLength(3);
    } finally {
        await socketServer.close();
    }
});

test('公共 API 修改和删除后，两个增量版本仍访问各自保存的真实接口', async ({page, anonymous, baseURL}) => {
    const headers = await login(page);
    const origin = new URL(baseURL!).origin;
    const calls: Array<{route: string; zone: string | null; header?: string}> = [];
    const service = await listenHttp((request, response) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1');
        if (request.headers.origin !== origin || !['/water/v1', '/water/v2'].includes(url.pathname)) {
            response.writeHead(404).end();
            return;
        }
        response.setHeader('Access-Control-Allow-Origin', origin);
        response.setHeader('Access-Control-Allow-Headers', 'X-Reading-Unit');
        response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        if (request.method === 'OPTIONS') {
            response.writeHead(204).end();
            return;
        }
        calls.push({route: url.pathname, zone: url.searchParams.get('zone'), header: request.headers['x-reading-unit'] as string});
        response.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({
            reading: url.pathname.endsWith('/v1') ? '旧版水位 18' : '新版水位 25',
        }));
    });
    const name = `分版本接口-${randomUUID()}`;
    const config = {name, url: `${service.origin}/water/v1`, method: 'GET', params: '{"zone":"东岸/北站"}', headers: '{"X-Reading-Unit":"cm"}'};
    let apiId: string | undefined;
    const removeApi = async () => {
        if (!apiId) return;
        const removed = await page.request.post('/api/commonApi/batchDel', {headers, data: [apiId]});
        expect(await removed.json()).toMatchObject({code: 200, data: true});
        apiId = undefined;
    };
    try {
        const created = await page.request.post('/api/commonApi/create', {headers, data: config});
        expect(await created.json()).toMatchObject({code: 200, data: 1});
        const found = await page.request.get('/api/commonApi/quickSearch', {headers, params: {search: name}});
        const matches = await found.json();
        expect(matches).toMatchObject({code: 200, data: [{name, id: expect.stringMatching(/^\d+$/)}]});
        apiId = matches.data[0].id;
        await editSavedProject(page, headers, readingProject({sourceType: 'commonApi', commonApi: {
            commonApiId: apiId, filter: 'data => data.reading',
        }}));
        const versionOne = await publishProject(page, {increment: true});
        const first = await anonymous.newPage();
        await first.goto(releaseUrl(versionOne));
        await expect(reading(first).getByText('旧版水位 18', {exact: true})).toBeVisible();

        const updated = await page.request.post('/api/commonApi/update', {headers, data: {...config, id: apiId, url: `${service.origin}/water/v2`}});
        expect(await updated.json()).toMatchObject({code: 200, data: true});
        const preview = await previewProject(page);
        await expect(reading(preview, viewSurface).getByText('新版水位 25', {exact: true})).toBeVisible();
        await preview.close();
        await first.reload();
        await expect(reading(first).getByText('旧版水位 18', {exact: true})).toBeVisible();

        const versionTwo = await publishProject(page, {increment: true});
        expect(versionTwo).not.toBe(versionOne);
        const second = await anonymous.newPage();
        await second.goto(releaseUrl(versionTwo));
        await expect(reading(second).getByText('新版水位 25', {exact: true})).toBeVisible();
        await removeApi();
        await Promise.all([first.reload(), second.reload()]);
        await expect(reading(first).getByText('旧版水位 18', {exact: true})).toBeVisible();
        await expect(reading(second).getByText('新版水位 25', {exact: true})).toBeVisible();
        expect(calls).toEqual(expect.arrayContaining([
            {route: '/water/v1', zone: '东岸/北站', header: 'cm'},
            {route: '/water/v2', zone: '东岸/北站', header: 'cm'},
        ]));
    } finally {
        try { await removeApi(); } finally {
            await service.close();
        }
    }
});

test('真实跨域 POST 轮询带上请求头，故障恢复后切换发布页会停止轮询并忽略迟到响应', async ({page, anonymous, baseURL}) => {
    const origin = new URL(baseURL!).origin;
    const preflights: string[] = [];
    const requests: Array<{method?: string; origin?: string; header?: string; body: string}> = [];
    let phase: 'unavailable' | 'online' | 'hold' = 'unavailable';
    let delayedResponse: ServerResponse | undefined;
    const service = await listenHttp((request, response) => {
        if (request.url !== '/readings' || request.headers.origin !== origin) {
            response.writeHead(404).end();
            return;
        }
        response.setHeader('Access-Control-Allow-Origin', origin);
        response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Datavisool-Reading');
        response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        if (request.method === 'OPTIONS') {
            preflights.push(request.headers['access-control-request-headers'] ?? '');
            response.writeHead(204).end();
            return;
        }
        let body = '';
        request.setEncoding('utf8');
        request.on('data', chunk => { body += chunk; });
        request.on('end', () => {
            requests.push({method: request.method, origin: request.headers.origin, header: request.headers['x-datavisool-reading'] as string, body});
            if (phase === 'hold') {
                delayedResponse = response;
                return;
            }
            response.writeHead(phase === 'online' ? 200 : 503, {'Content-Type': 'application/vnd.datavisool.reading+json'});
            response.end(JSON.stringify({reading: phase === 'online' ? 'HTTP 已恢复' : '服务暂不可用'}));
        });
    });

    try {
        const headers = await login(page);
        await editSavedProject(page, headers, readingProject({sourceType: 'static', staticData: {value: '新页面稳定值'}}));
        const staticRelease = await publishProject(page, {increment: true});
        await editSavedProject(page, headers, readingProject({sourceType: 'api', apiData: {
            url: `${service.origin}/readings`, method: 'post', headers: {'X-Datavisool-Reading': 'fixture'},
            params: {site: '东区', level: 0}, filter: 'data => data.reading', autoFlush: true, frequency: 1,
        }}));
        const published = await publishProject(page, {increment: true});
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(published));
        const output = reading(visitor);
        await expect(output.getByText('数据加载失败...')).toBeVisible();
        expect(preflights.some(value => value.includes('x-datavisool-reading'))).toBe(true);
        expect(requests[0]).toMatchObject({method: 'POST', origin, header: 'fixture'});
        expect(JSON.parse(requests[0].body)).toEqual({site: '东区', level: 0});
        phase = 'online';
        await expect(output.getByText('HTTP 已恢复', {exact: true})).toBeVisible();
        await expect(output.getByText('数据加载失败...')).toHaveCount(0);

        phase = 'hold';
        await expect.poll(() => Boolean(delayedResponse)).toBe(true);
        await backWithinDocument(visitor, releaseUrl(staticRelease));
        await expect(output.getByText('新页面稳定值', {exact: true})).toBeVisible();
        const stoppedAt = requests.length;
        if (delayedResponse && !delayedResponse.destroyed) {
            delayedResponse.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({reading: '旧页面迟到读数'}));
        }
        await delay(2200);
        expect(requests).toHaveLength(stoppedAt);
        await expect(output.getByText('新页面稳定值', {exact: true})).toBeVisible();
        await expect(output.getByText('旧页面迟到读数', {exact: true})).toHaveCount(0);
    } finally {
        await service.close();
    }
});

test('真实 Mosquitto 上的 MQTT 5 多主题订阅、QoS 1 和重连在匿名发布页生效', async ({page, anonymous}, info) => {
    test.skip(process.env.DATAVISOOL_E2E_MQTT_DOCKER !== '1', '需要本机 Docker 中的 Mosquitto 测试镜像');
    const broker = await startMosquitto();
    const clientId = `datavisool-reader-${randomUUID().slice(0, 8)}`;
    const zone = `datavisool/${clientId}`;
    const flowFilter = `${zone}/line 1/+`;
    const flow = `${zone}/line 1/flow`;
    const alarm = `${zone}/alarm`;
    const outside = `${zone}/line 2/flow`;
    const send = async (messages: Array<[topic: string, reading: string]>) => {
        const publisher = await connectAsync(broker.tcpUrl, {protocolVersion: 5, reconnectPeriod: 0, connectTimeout: 3000});
        try {
            for (const [topic, reading] of messages)
                await publisher.publishAsync(topic, JSON.stringify({reading}), {qos: 1});
        } finally {
            await publisher.endAsync(true);
        }
    };
    const subscribed = async (times: number) => {
        const lines = (await broker.logs()).split(/\r?\n/);
        return [flowFilter, alarm].every(topic => lines.filter(line => line.endsWith(` ${clientId} 1 ${topic}`)).length >= times);
    };
    try {
        const headers = await login(page);
        await editSavedProject(page, headers, readingProject({sourceType: 'mqtt', mqtt: {
            host: 'ws://127.0.0.1', port: broker.websocketPort, path: '/mqtt', clientId,
            protocolVersion: 5, topics: `${flowFilter}, ${alarm}`, reconnectPeriod: 250, qos: 1,
            filter: 'packet => JSON.parse(packet.message).reading',
        }}));
        const published = await publishProject(page, {increment: true});
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(published));
        await expect.poll(() => subscribed(1), {timeout: 12_000}).toBe(true);
        expect(await broker.logs()).toContain(`as ${clientId} (p5`);
        const output = reading(visitor);
        await send([[flow, 'MQTT 流量读数']]);
        await expect(output.getByText('MQTT 流量读数', {exact: true})).toBeVisible();
        await send([[outside, '隔离主题读数']]);
        await expect(output.getByText('隔离主题读数', {exact: true}).waitFor({timeout: 650})).rejects.toThrow(/Timeout/);
        await send([[alarm, 'MQTT 告警读数']]);
        await expect(output.getByText('MQTT 告警读数', {exact: true})).toBeVisible();

        await broker.restart();
        await expect.poll(() => subscribed(2), {timeout: 16_000}).toBe(true);
        await send([[flow, 'MQTT 重连后的读数']]);
        await expect(output.getByText('MQTT 重连后的读数', {exact: true})).toBeVisible();
        await send([[alarm, 'MQTT 重连后的告警']]);
        await expect(output.getByText('MQTT 重连后的告警', {exact: true})).toBeVisible();
        await expect.poll(() => broker.logs()).toContain(`Received PUBACK from ${clientId}`);
        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect.poll(() => broker.logs()).toContain(`Received DISCONNECT from ${clientId}`);
    } finally {
        try { await info.attach('Mosquitto 通信记录', {contentType: 'text/plain', body: await broker.logs()}); }
        finally {
            await broker.close();
        }
    }
});

test('蓝图 WebSocket 与真实服务双向收发，再次初始化只保留新连接', async ({page, anonymous}) => {
    const socketServer = await listenWebSocket(wireProtocol);
    try {
        const headers = await login(page);
        await editSavedProject(page, headers, communicationBlueprint('ws', 'BPWebSocketNode', {
            url: socketServer.url, protocols: `datavisool.readings.v1, ${wireProtocol}`, filter: 'text => JSON.parse(text)',
        }, [
            ['open-connection:click:1', 'ws:init:0'],
            ['send-reading:click:1', 'make-payload:execute:0'], ['make-payload:afterExecute:1', 'ws:send:0'],
            ['ws:onOpen:1', 'track-open:execute:0'], ['ws:onMessage:1', 'track-message:execute:0'], ['ws:onClose:1', 'track-close:execute:0'],
        ]));
        const released = await publishProject(page, {increment: true});
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(released));
        const connect = visitor.getByRole('button', {name: '建立测试连接'});
        const send = visitor.getByRole('button', {name: '发送测试数据'});
        await connect.click();
        await expect.poll(() => blueprintEvents(visitor)).toEqual([['open', connectionButton]]);
        const [first] = socketServer.connections;
        expect(first.socket.protocol).toBe(wireProtocol);
        await send.click();
        await expect.poll(() => first.sentByBrowser).toEqual(['{"reading":42}']);
        first.socket.send('{"ack":"第一条连接"}');
        await expect.poll(() => blueprintEvents(visitor)).toHaveLength(2);

        await connect.click();
        await expect.poll(() => socketServer.connections.length).toBe(2);
        const second = socketServer.connections[1];
        await expect.poll(() => first.closed).toBe(true);
        await expect.poll(() => blueprintEvents(visitor)).toEqual([
            ['open', connectionButton], ['message', {ack: '第一条连接'}], ['open', connectionButton],
        ]);
        await send.click();
        await expect.poll(() => second.sentByBrowser).toEqual(['{"reading":42}']);
        expect(first.sentByBrowser).toHaveLength(1);
        second.socket.send('{"ack":"第二条连接"}');
        await expect.poll(() => blueprintEvents(visitor)).toEqual([
            ['open', connectionButton], ['message', {ack: '第一条连接'}], ['open', connectionButton], ['message', {ack: '第二条连接'}],
        ]);
        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect.poll(() => second.closed).toBe(true);
    } finally {
        await socketServer.close();
    }
});

test('蓝图 MQTT 主题保留内部空格，重复订阅后真实断线与重连各触发一次', async ({page, anonymous}, info) => {
    test.skip(process.env.DATAVISOOL_E2E_MQTT_DOCKER !== '1', '需要本机 Docker 中的 Mosquitto 测试镜像');
    const broker = await startMosquitto();
    const clientId = `datavisool-blueprint-${randomUUID().slice(0, 8)}`;
    const first = `${clientId}/line 1/flow`;
    const second = `${clientId}/alarm`;
    let peer: MqttClient | undefined;
    const appPublishes: string[] = [];
    const connectPeer = async () => {
        peer = await connectAsync(broker.tcpUrl, {protocolVersion: 5, reconnectPeriod: 0, connectTimeout: 5000});
        peer.on('message', (topic, bytes) => {
            if (bytes.toString() === '{"reading":42}') appPublishes.push(topic);
        });
        await peer.subscribeAsync([first, second], {qos: 1});
        return peer;
    };
    const subscriptionAcks = async () => (await broker.logs()).split(/\r?\n/)
        .filter(line => line.includes(`Sending SUBACK to ${clientId}`)).length;
    try {
        const headers = await login(page);
        await editSavedProject(page, headers, communicationBlueprint('mq', 'BPMqttNode', {
            host: 'ws://127.0.0.1', port: broker.websocketPort, path: '/mqtt', clientId, protocolVersion: 5,
            topics: `${first}, ${second}, `, qos: 1, reconnectPeriod: 1000,
            filter: 'packet => ({topic: packet.topic, reading: JSON.parse(packet.message).reading})',
        }, [
            ['open-connection:click:1', 'mq:subscribe:0'],
            ['send-reading:click:1', 'make-payload:execute:0'], ['make-payload:afterExecute:1', 'mq:publish:0'],
            ['mq:connect:1', 'track-open:execute:0'], ['mq:message:1', 'track-message:execute:0'], ['mq:close:1', 'track-close:execute:0'],
        ]));
        const released = await publishProject(page, {increment: true});
        const publisher = await connectPeer();

        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(released));
        const subscribe = visitor.getByRole('button', {name: '建立测试连接'});
        const send = visitor.getByRole('button', {name: '发送测试数据'});
        const lifecycle = async () => (await blueprintEvents(visitor)).filter(([event]) => event !== 'message');
        await subscribe.click();
        await expect.poll(subscriptionAcks).toBe(1);
        await expect.poll(lifecycle).toEqual([['open', connectionButton]]);
        await publisher.publishAsync(first, '{"reading":"外部流量"}', {qos: 1});
        await expect.poll(() => blueprintEvents(visitor)).toContainEqual(['message', {topic: first, reading: '外部流量'}]);

        await publisher.publishAsync(second, '{"reading":"外部告警"}', {qos: 1});
        await expect.poll(() => blueprintEvents(visitor), {message: '第二个主题应触发蓝图接收事件'})
            .toContainEqual(['message', {topic: second, reading: '外部告警'}]);
        await send.click();
        await expect.poll(() => [...appPublishes].sort()).toEqual([first, second].sort());

        await subscribe.click();
        await subscribe.click();
        await publisher.endAsync();
        await broker.restart();
        await expect.poll(subscriptionAcks, {timeout: 16_000}).toBeGreaterThan(1);
        await expect.poll(lifecycle).toEqual([['open', connectionButton], ['close', connectionButton], ['open', connectionButton]]);
        const recovered = await connectPeer();
        const restoredReading = '重连后流量';
        await recovered.publishAsync(first, JSON.stringify({reading: restoredReading}), {qos: 1});
        await expect.poll(() => blueprintEvents(visitor)).toContainEqual(['message', {topic: first, reading: restoredReading}]);
        appPublishes.length = 0;
        await send.click();
        await expect.poll(() => [...appPublishes].sort()).toEqual([first, second].sort());
        const restoredEvents = (await blueprintEvents(visitor)).filter(([event, value]) =>
            event === 'message' && (value as {reading?: unknown})?.reading === restoredReading);
        expect(restoredEvents).toEqual([['message', {topic: first, reading: restoredReading}]]);

        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect.poll(() => broker.logs()).toContain(`Received DISCONNECT from ${clientId}`);
    } finally {
        try { await info.attach('蓝图 MQTT 订阅和收发记录', {contentType: 'text/plain', body: await broker.logs()}); }
        finally {
            try { await peer?.endAsync(true); } finally { await broker.close(); }
        }
    }
});

test('蓝图 MQTT 鉴权失败时不触发打开，修正配置后接收首条保留消息', async ({page, anonymous}, info) => {
    test.skip(process.env.DATAVISOOL_E2E_MQTT_DOCKER !== '1', '需要本机 Docker 中的 Mosquitto 测试镜像');
    const credentials = {username: 'fixture-blueprint', password: randomUUID()};
    const broker = await startMosquitto(credentials);
    const clientId = `datavisool-bp-auth-${randomUUID().slice(0, 8)}`;
    const topic = `${clientId}/last`;
    const address = `ws://127.0.0.1:${broker.websocketPort}/mqtt`;
    const snapshot = (password: string) => communicationBlueprint('mq', 'BPMqttNode', {
        ...credentials, password, host: 'ws://127.0.0.1', port: broker.websocketPort, path: '/mqtt', clientId,
        protocolVersion: 4, topics: topic, qos: 1, reconnectPeriod: 0, filter: 'packet => JSON.parse(packet.message).reading',
    }, [
        ['open-connection:click:1', 'mq:subscribe:0'], ['mq:connect:1', 'track-open:execute:0'],
        ['mq:message:1', 'track-message:execute:0'], ['mq:close:1', 'track-close:execute:0'],
    ]);
    try {
        const headers = await login(page);
        const project = await editSavedProject(page, headers, snapshot('fixture-wrong-password'));
        const release = await publishProject(page);
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        const subscribe = visitor.getByRole('button', {name: '建立测试连接'});
        const [wire] = await Promise.all([
            visitor.waitForEvent('websocket', {predicate: socket => socket.url() === address}),
            subscribe.click(),
        ]);
        await expect.poll(() => wire.isClosed(), {timeout: 12_000}).toBe(true);
        const rejectionLog = await broker.logs();
        expect(rejectionLog).toMatch(/not authori[sz]ed|Sending CONNACK to .*\(0, 5\)/i);
        expect(rejectionLog).not.toContain(`Received SUBSCRIBE from ${clientId}`);
        expect(await blueprintEvents(visitor)).toEqual([]);

        const publisher = await connectAsync(broker.tcpUrl, {...credentials, protocolVersion: 4, reconnectPeriod: 0, connectTimeout: 5000});
        try {
            await publisher.publishAsync(topic, '{"reading":"等待新连接的保留读数"}', {qos: 1, retain: true});
        } finally {
            await publisher.endAsync(true);
        }

        const corrected = await page.request.post('/api/project/update', {headers, data: {
            id: project, dataJson: JSON.stringify(snapshot(credentials.password)),
        }});
        expect(await corrected.json()).toMatchObject({code: 200, data: true});
        await page.reload();
        expect(await publishProject(page)).toBe(release);
        await visitor.reload();
        await subscribe.click();
        await expect.poll(() => blueprintEvents(visitor), {timeout: 12_000}).toEqual([
            ['open', connectionButton], ['message', '等待新连接的保留读数'],
        ]);
        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect.poll(() => broker.logs()).toContain(`Received DISCONNECT from ${clientId}`);
    } finally {
        try { await info.attach('蓝图 MQTT 鉴权和保留消息记录', {contentType: 'text/plain', body: await broker.logs()}); }
        finally { await broker.close(); }
    }
});

test('MQTT 3.1.1 鉴权失败后修正发布配置，原链接能收到 Broker 的保留消息', async ({page, anonymous}, info) => {
    test.skip(process.env.DATAVISOOL_E2E_MQTT_DOCKER !== '1', '需要本机 Docker 中的 Mosquitto 测试镜像');
    const credentials = {username: 'fixture-reader', password: randomUUID()};
    const broker = await startMosquitto(credentials);
    const clientId = `datavisool-retained-${randomUUID().slice(0, 8)}`;
    const topic = `${clientId}/last`;
    const snapshot = (password: string) => readingProject({sourceType: 'mqtt', mqtt: {
        ...credentials, password, host: 'ws://127.0.0.1', port: broker.websocketPort, clientId,
        protocolVersion: 4, topics: topic, qos: 1, reconnectPeriod: 0,
        filter: 'packet => JSON.parse(packet.message).reading',
    }});
    try {
        const headers = await login(page);
        const project = await editSavedProject(page, headers, snapshot('fixture-wrong-password'));
        const release = await publishProject(page);
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        const output = reading(visitor);
        await expect(output.getByText('数据加载失败...')).toBeVisible({timeout: 12_000});
        expect(await broker.logs()).toMatch(/not authori[sz]ed|Sending CONNACK to .*\(0, 5\)/i);
        expect(await broker.logs()).not.toContain(`Received SUBSCRIBE from ${clientId}`);

        const peer = await connectAsync(broker.tcpUrl, {...credentials, protocolVersion: 4, reconnectPeriod: 0, connectTimeout: 5000});
        try {
            await peer.publishAsync(topic, '{"reading":"断开期间保留的读数"}', {qos: 1, retain: true});
        } finally {
            await peer.endAsync(true);
        }
        const corrected = await page.request.post('/api/project/update', {headers, data: {
            id: project, dataJson: JSON.stringify(snapshot(credentials.password)),
        }});
        expect(await corrected.json()).toMatchObject({code: 200, data: true});
        await page.reload();
        expect(await publishProject(page)).toBe(release);
        await visitor.reload();
        await expect(output.getByText('断开期间保留的读数', {exact: true})).toBeVisible({timeout: 12_000});
        await expect(output.getByText('数据加载失败...')).toHaveCount(0);
        expect(await broker.logs()).toContain(`as ${clientId} (p2`);
        await backWithinDocument(visitor, '/login');
        await expect(visitor.locator('input[autocomplete="username"]')).toBeVisible();
        await expect.poll(() => broker.logs()).toContain(`Received DISCONNECT from ${clientId}`);
    } finally {
        try { await info.attach('MQTT 鉴权和保留消息记录', {contentType: 'text/plain', body: await broker.logs()}); }
        finally {
            await broker.close();
        }
    }
});
