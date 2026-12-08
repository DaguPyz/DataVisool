/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {afterEach, expect, it, vi} from 'vitest';
import {AnchorPointType} from '@datavisool/sdk/types';
import type {BlueprintNodeExecutionContext} from '@datavisool/sdk/plugin/contracts/editorBlueprint';

const connections = vi.hoisted(() => ({mqtt: vi.fn(), filter: vi.fn()}));
vi.mock('mqtt', () => ({default: {connect: connections.mqtt}}));
vi.mock('@/util/DataUtil.ts', () => ({default: {applyFilterAsync: connections.filter}}));

import BPWebSocketNodeController from '@/plugins/blueprint-node-websocket/BPWebSocketNodeController.ts';
import BPMqttNodeController from '@/plugins/blueprint-node-mqtt/BPMqttNodeController.ts';

function execution(anchorId: string, emit: BlueprintNodeExecutionContext['emit']): BlueprintNodeExecutionContext {
    return {
        anchorId,
        anchorType: AnchorPointType.INPUT,
        isActive: () => true,
        emit,
        scene: {readLayers: () => ({}), setLayerVisible: vi.fn(), mountLayer: () => () => {}},
    };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

it('runs saved WebSocket actions and drops a delayed message after closing its socket', async () => {
    const send = vi.fn();
    const close = vi.fn();
    const opened = vi.fn();
    let socket!: FixtureSocket;
    class FixtureSocket {
        onopen!: () => void;
        onmessage!: (event: {data: string}) => Promise<void>;
        onclose!: () => void;
        send = send;
        close = close;
        constructor(url: string, protocols: string[]) { socket = this; opened(url, protocols); }
    }
    vi.stubGlobal('WebSocket', FixtureSocket);
    const filter = 'legacy-websocket-filter';
    connections.filter.mockResolvedValue('filtered');
    const controller = new BPWebSocketNodeController({
        nodeConfig: {url: 'ws://fixture.invalid/socket', protocols: 'legacy, v2', filter},
    });
    const emit = vi.fn();
    controller.execute(execution('init', emit), 'start');
    expect(opened).toHaveBeenCalledWith('ws://fixture.invalid/socket', ['legacy', 'v2']);
    socket.onopen();
    controller.execute(execution('send', emit), {value: 42});
    expect(send).toHaveBeenCalledWith('{"value":42}');
    await socket.onmessage({data: 'before-stop'});
    expect(connections.filter).toHaveBeenLastCalledWith('before-stop', filter);
    socket.onclose();
    expect(emit.mock.calls).toEqual([['onOpen', 'start'], ['onMessage', 'filtered'], ['onClose', 'start']]);

    let finish!: (result: string) => void;
    connections.filter.mockReturnValueOnce(new Promise<string>(resolve => { finish = resolve; }));
    const pending = socket.onmessage({data: 'late'});
    controller.destroy();
    finish('ignored');
    await pending;
    expect(close).toHaveBeenCalledOnce();
    expect(emit).toHaveBeenCalledTimes(3);
});

it('runs saved MQTT subscriptions and publishing and releases the connection on destroy', async () => {
    const listeners = new Map<string, (...args: any[]) => unknown>();
    const client = {
        subscribe: vi.fn((_topics, _options, callback) => callback(null)),
        publish: vi.fn(),
        on: vi.fn((event, listener) => { listeners.set(event, listener); }),
        end: vi.fn(),
    };
    connections.mqtt.mockReturnValue(client);
    connections.filter.mockResolvedValue({reading: 8});
    const filter = 'legacy-mqtt-filter';
    const controller = new BPMqttNodeController({
        nodeConfig: {host: 'ws://fixture.invalid', port: 1884, path: '/mqtt', topics: 'legacy, second reading, ', qos: 1, filter},
    });
    const emit = vi.fn();
    controller.execute(execution('subscribe', emit), 'startup');
    expect(connections.mqtt).toHaveBeenCalledWith('ws://fixture.invalid:1884/mqtt', expect.any(Object));
    expect(client.subscribe).toHaveBeenCalledWith(['legacy', 'second reading'], {qos: 1}, expect.any(Function));
    expect(emit).not.toHaveBeenCalled();
    listeners.get('connect')!();
    controller.execute(execution('subscribe', emit), 'duplicate');
    expect(client.subscribe).toHaveBeenCalledOnce();
    controller.execute(execution('publish', emit), 'payload');
    expect(client.publish.mock.calls).toEqual([['legacy', 'payload'], ['second reading', 'payload']]);
    await listeners.get('message')!('legacy', 'reading');
    expect(connections.filter).toHaveBeenCalledWith({topic: 'legacy', message: 'reading'}, filter);
    listeners.get('close')!();
    listeners.get('close')!();
    expect(emit.mock.calls).toEqual([['connect', 'startup'], ['message', {reading: 8}], ['close', 'startup']]);

    let finish!: (result: string) => void;
    connections.filter.mockReturnValueOnce(new Promise<string>(resolve => { finish = resolve; }));
    const pending = listeners.get('message')!('legacy', 'in-progress');
    controller.destroy();
    finish('ignored');
    await pending;
    listeners.get('connect')!();
    await listeners.get('message')!('legacy', 'late');
    expect(client.end).toHaveBeenCalledOnce();
    expect(emit).toHaveBeenCalledTimes(3);
});
