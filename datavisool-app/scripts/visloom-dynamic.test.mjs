/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {createEventKey, PluginStopCancelledError} from '@datavisool/sdk/plugin';
import {createAgentToolsPlugin} from '../src/plugins/agent-tools/agentToolsPlugin.ts';
import {agentToolsKey} from '@datavisool/sdk/plugin/contracts/agent';
import {Visloom, PluginLifecycleError, PluginStopBlockedError} from '../src/visloom/index.ts';

const plugin = (id, options = {}) => ({id, version: '1.0.0', requires: [], provides: [], activate() {}, ...options});
const provider = (id, name, value) => plugin(id, {provides: [name], activate: ctx => ctx.provide(name, value)});
const status = (app, id) => app.getPluginStatus(id)?.state;

test('waiting chains wake in dependency order; only active startup dependents block stop', async () => {
    const app = new Visloom();
    await app.start([]);
    const notifications = [];
    const unsubscribe = app.subscribePluginStatus(snapshot => notifications.push(snapshot));
    assert.deepEqual(notifications, [[]]);
    const order = [];
    const page = plugin('page', {requires: ['forecast'], activate(ctx) { order.push(ctx.get('forecast')); }});
    const forecast = plugin('forecast', {
        requires: ['city', 'weather'], provides: ['forecast'],
        activate(ctx) { order.push('forecast'); ctx.provide('forecast', ctx.get('city') + ctx.get('weather')); },
    });
    assert.equal((await app.registerPlugin(page)).state, 'waiting');
    assert.deepEqual((await app.registerPlugin(forecast)).missingRequires, ['city', 'weather']);
    await app.registerPlugin(provider('city', 'city', 'Paris '));
    assert.deepEqual(app.getPluginStatus('forecast').missingRequires, ['weather']);
    await app.stopPlugin('city');
    assert.deepEqual(app.getPluginStatus('forecast').missingRequires, ['city', 'weather']);
    await Promise.all([
        app.registerPlugin(provider('weather', 'weather', '12°C')), app.registerPlugin(provider('city', 'city', 'Paris ')),
    ]);
    assert.deepEqual(order, ['forecast', 'Paris 12°C']);
    assert.equal(status(app, 'page'), 'active');
    assert.deepEqual(app.getStopBlockers('city'), ['forecast']);
    await assert.rejects(app.stopPlugin('forecast'), error =>
        error instanceof PluginStopBlockedError && error.pluginId === 'forecast' && error.dependentIds.join() === 'page');
    assert.equal(status(app, 'forecast'), 'active');
    assert.ok(notifications.some(snapshot => snapshot.some(s => s.id === 'forecast' && s.state === 'activating')));
    const count = notifications.length;
    unsubscribe();
    await app.stop();
    assert.equal(notifications.length, count);
    assert.deepEqual(app.getPluginStatuses(), []);
});

test('reject duplicate IDs, duplicate providers and cycles even when another dependency is missing', async () => {
    const app = new Visloom();
    await app.start([provider('host', 'existing', 1)]);
    await app.registerPlugin(plugin('a', {requires: ['b', 'absent'], provides: ['a']}));
    await assert.rejects(app.registerPlugin(plugin('a')), /Duplicate plugin ID/);
    await assert.rejects(app.registerPlugin(provider('other', 'a', 2)), /multiple providers/);
    await assert.rejects(app.registerPlugin(provider('other', 'existing', 2)), /multiple providers/);
    await assert.rejects(app.registerPlugin(plugin('b', {requires: ['a'], provides: ['b']})), /dependency cycle/);
    await assert.rejects(app.registerPlugin(plugin('self', {requires: ['s'], provides: ['s']})), /self -> self/);
    assert.equal(app.getPluginStatus('b'), undefined);
    await app.stopPlugin('a');
    await app.registerPlugin(provider('other', 'a', 2));
    assert.equal(app.get('existing'), 1);
    await app.stop();
});

for (const failure of ['activate', 'missing-service', 'commit', 'none']) {
    test(`async activation publishes UI, services and listeners at commit (${failure})`, async () => {
        const app = new Visloom();
        const event = createEventKey('test/dynamic-event');
        const calls = [];
        const views = new Set(['builtin']);
        let host;
        await app.start([plugin('host', {provides: ['views'], activate(ctx) {
            host = ctx;
            ctx.on(event, () => calls.push('host'));
            ctx.provide('views', {add(id) {
                if (views.has(id)) throw new Error('duplicate view');
                views.add(id);
                return () => { views.delete(id); };
            }}, {add: 'cleanup'});
        }})]);
        const reached = Promise.withResolvers();
        const release = Promise.withResolvers();
        let savedContext;
        const installing = app.registerPlugin(plugin('extension', {
            requires: ['views'], provides: ['newService'],
            async activate(ctx) {
                savedContext = ctx;
                ctx.views.add('page');
                ctx.views.add('cancelled')();
                if (failure === 'commit') ctx.views.add('builtin');
                ctx.on(event, () => calls.push('extension'));
                if (failure !== 'missing-service') ctx.provide('newService', 42);
                reached.resolve();
                await release.promise;
                if (failure === 'activate') throw new Error('deliberate failure');
            },
        }));
        await reached.promise;
        assert.deepEqual([...views], ['builtin']);
        assert.equal(status(app, 'extension'), 'activating');
        assert.throws(() => app.get('newService'));
        await host.emit(event);
        assert.deepEqual(calls, ['host']);
        release.resolve();
        if (failure === 'none') {
            assert.equal((await installing).state, 'active');
            assert.equal(app.get('newService'), 42);
            assert.deepEqual([...views], ['builtin', 'page']);
            await host.emit(event);
            assert.deepEqual(calls, ['host', 'host', 'extension']);
            await app.stopPlugin('extension');
        } else {
            await assert.rejects(installing, PluginLifecycleError);
            assert.equal(status(app, 'extension'), 'failed');
            assert.ok(app.getPluginStatus('extension').error instanceof PluginLifecycleError);
        }
        assert.deepEqual([...views], ['builtin']);
        assert.throws(() => app.get('newService'));
        assert.throws(() => savedContext.get('views'), /no longer active/);
        calls.length = 0;
        await host.emit(event);
        assert.deepEqual(calls, ['host']);
        await app.registerPlugin(provider('extension', 'newService', 43));
        assert.equal(app.get('newService'), 43);
        await app.stop();
    });
}

test('frozen services keep live reads and use contribution methods declared for each capability', async () => {
    const app = new Visloom();
    const recorded = [];
    let current = 1;
    const service = Object.freeze({
        get value() { return current; },
        add(id) { recorded.push(id); return () => recorded.push('-' + id); },
    });
    await app.start([plugin('owner', {provides: ['scoped', 'direct'], activate(ctx) {
        ctx.provide('scoped', service, {add: 'cleanup'});
        ctx.provide('direct', service, {});
    }})]);
    await app.registerPlugin(plugin('consumer', {requires: ['scoped', 'direct'], activate(ctx) {
        const {scoped, direct} = ctx;
        scoped.add('staged');
        ctx.onDispose(direct.add('direct'));
        assert.deepEqual(recorded, ['direct']);
        assert.equal(scoped.value, 1);
        current = 2;
        assert.equal(scoped.value, 2);
        assert.deepEqual(Object.keys(scoped), ['value', 'add']);
    }}));
    assert.deepEqual(recorded, ['direct', 'staged']);
    await app.stop();
    assert.deepEqual(recorded, ['direct', 'staged', '-direct', '-staged']);
});

test('asynchronous contribution cleanup supports cancellation and retry after a failed withdrawal', async () => {
    const app = new Visloom();
    const installed = [];
    let fail = true;
    await app.start([plugin('owner', {provides: ['views'], activate(ctx) {
        ctx.provide('views', {add(id) {
            installed.push(id);
            return async () => {
                if (fail) { fail = false; throw Error('busy view'); }
                installed.splice(installed.indexOf(id), 1);
            };
        }}, {add: 'asyncCleanup'});
    }})]);
    await app.registerPlugin(plugin('consumer', {requires: ['views'], async activate(ctx) {
        const cancelled = ctx.views.add('cancelled');
        assert.ok(cancelled() instanceof Promise);
        await cancelled();
        const withdraw = ctx.views.add('committed');
        ctx.onStop({withdraw});
    }}));
    assert.deepEqual(installed, ['committed']);
    await assert.rejects(app.stopPlugin('consumer'), /busy view/);
    assert.equal(status(app, 'consumer'), 'active');
    await app.stopPlugin('consumer');
    assert.deepEqual(installed, []);
    await app.stop();
});

test('a failed waiting consumer does not undo its provider or prevent a sibling from activating', async () => {
    const app = new Visloom();
    await app.start([]);
    await app.registerPlugin(plugin('bad', {requires: ['data'], activate() { throw new Error('consumer failed'); }}));
    await app.registerPlugin(plugin('good', {requires: ['data']}));
    await app.registerPlugin(provider('provider', 'data', {}));
    assert.equal(status(app, 'provider'), 'active');
    assert.equal(status(app, 'bad'), 'failed');
    assert.equal(status(app, 'good'), 'active');
    await app.stop();
});

test('runtime-only consumers connect in either installation order, including replacement and cancellation', async () => {
    const app = new Visloom();
    await app.start([]);
    const calls = [];
    let cancel = true;
    const runtimeProvider = plugin('runtime-provider', {provides: ['optional'], activate(ctx) {
        ctx.provide('optional', 1);
        ctx.onStop({prepare() { if (cancel) throw new PluginStopCancelledError(); }});
    }});
    const consumer = plugin('consumer', {runtimeRequires: ['optional'], activate(ctx) {
        ctx.onRuntimeService('optional', value => { calls.push(value); return () => calls.push('offline'); });
    }});
    await app.registerPlugin(runtimeProvider);
    await app.registerPlugin(consumer);
    assert.deepEqual(calls, [1]);
    await assert.rejects(app.stopPlugin('runtime-provider'), PluginStopCancelledError);
    assert.equal(status(app, 'runtime-provider'), 'active');
    cancel = false;
    await app.stopPlugin('runtime-provider');
    await app.registerPlugin(provider('replacement', 'optional', 2));
    await app.stopPlugin('consumer');
    assert.deepEqual(calls, [1, 'offline', 2, 'offline']);
    await app.stop();
});

test('stop waits for an in-flight activation and drops waiting declarations before restarting', async () => {
    const app = new Visloom();
    await app.start([]);
    const release = Promise.withResolvers();
    const pending = app.registerPlugin(plugin('slow', {activate: () => release.promise}));
    const duplicate = app.registerPlugin(plugin('slow'));
    const waiting = app.registerPlugin(plugin('wait', {requires: ['never']}));
    const stopping = app.stop();
    assert.equal(stopping, app.stop());
    await assert.rejects(app.registerPlugin(plugin('late')), /running/);
    release.resolve();
    await pending;
    await assert.rejects(duplicate, /Duplicate plugin ID/);
    await waiting;
    await stopping;
    await app.start([]);
    await app.registerPlugin(plugin('wait'));
    assert.deepEqual(app.getPluginStatuses().map(s => s.id), ['wait']);
    await app.stop();
});

test('P still rejects missing dependencies and rolls back the whole startup batch in reverse order', async () => {
    const app = new Visloom();
    const log = [];
    const a = plugin('a', {provides: ['service'], activate(ctx) { log.push('a'); ctx.provide('service', 1); },
        deactivate() { log.push('-a'); }});
    const b = plugin('b', {requires: ['service'], activate() { log.push('b'); throw Error('b failed'); },
        deactivate() { log.push('-b'); }});
    await assert.rejects(app.start([b]), /no provider/);
    assert.deepEqual(log, []);
    await assert.rejects(app.start([b, a]), PluginLifecycleError);
    assert.deepEqual(log, ['a', 'b', '-b', '-a']);
    assert.deepEqual(app.getPluginStatuses(), []);
    await app.start([a]);
    assert.equal(app.get('service'), 1);
    await app.stop();
});

test('业务插件可先启动，工具服务重新启用后自动登记，旧调用失效', async () => {
    const app = new Visloom();
    const started = Promise.withResolvers();
    const lookup = plugin('station-directory', {
        runtimeRequires: [agentToolsKey],
        activate(ctx) {
            ctx.onRuntimeService(agentToolsKey, tools => tools.register({
                name: 'find_station', description: '按名称搜索站点', permission: 'read',
                executor: 'frontend', parameters: {type: 'object'},
                execute(input, session, signal) {
                    started.resolve(signal);
                    return new Promise(resolve => signal.addEventListener('abort', () => resolve('late')));
                },
            }));
        },
    });
    await app.start([lookup]);
    assert.equal(status(app, lookup.id), 'active');
    await app.registerPlugin(createAgentToolsPlugin());
    const first = app.get(agentToolsKey);
    const handle = first.get('find_station');
    const signal = new AbortController().signal;
    const pending = handle.execute({}, {}, signal);
    const call = await started.promise;
    await app.stopPlugin('agent-tools');
    assert.ok(call.aborted);
    await assert.rejects(pending, {name: 'AbortError'});
    assert.deepEqual(first.list(), []);
    await app.registerPlugin(createAgentToolsPlugin());
    const second = app.get(agentToolsKey);
    assert.notEqual(second, first);
    assert.deepEqual(second.snapshot().frontendTools, ['find_station']);
    await assert.rejects(handle.execute({}, {}, signal), {name: 'AbortError'});
    await app.stopPlugin(lookup.id);
    assert.deepEqual(second.list(), []);
    await app.stop();
});
