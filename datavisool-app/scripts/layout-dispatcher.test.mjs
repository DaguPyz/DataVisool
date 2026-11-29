/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import test from 'node:test';
import {layoutResolvedKey} from '@datavisool/sdk/plugin/contracts/layout';
import {createWorkbenchRegionRegistry} from '@datavisool/sdk/plugin/contracts/workbenchLayout';
import {createAppRuntime, mountAppRuntime} from '../src/bootstrap/createAppRuntime.ts';
import {createLayoutDispatcherPlugin} from '../src/plugins/layout-dispatcher/layoutDispatcherPlugin.ts';

const workbench = {interfaceVersion: 1, fallback: {layoutId: 'workbench.classic', pluginId: 'classic'}};
const reports = {interfaceVersion: 2, fallback: {layoutId: 'reports.classic', pluginId: 'reports-classic'}};

function registerCandidate({sceneId = 'workbench', layoutId, pluginId, interfaceVersion = 1, priority = 0,
    isDefault, fallback, create = () => ({api: {layoutId}})}) {
    return {
        id: pluginId,
        version: '0.1.0',
        requires: ['layout'],
        provides: [],
        activate(context) {
            const method = fallback ? 'registerFallback' : 'registerLayout';
            const candidate = context.layout[method]({sceneId, layoutId, pluginId, interfaceVersion, priority, isDefault, create});
            context.onDispose(candidate.dispose);
        },
    };
}

test('startup validates registrations, each scene opens only when requested and waits for its contributions', async t => {
    t.mock.method(console, 'warn', () => {});
    const contributed = [];
    const startup = await createAppRuntime([
        createLayoutDispatcherPlugin({scenes: {workbench, reports}, layouts: {reports: 'shared'}}),
        registerCandidate({...workbench.fallback, fallback: true}),
        registerCandidate({...reports.fallback, sceneId: 'reports', interfaceVersion: 2, fallback: true}),
        registerCandidate({layoutId: 'shared', pluginId: 'workbench-shared', priority: 20}),
        registerCandidate({layoutId: 'workbench.default', pluginId: 'workbench-default', priority: 20, isDefault: true}),
        registerCandidate({layoutId: 'workbench.invalid', pluginId: 'workbench-invalid', interfaceVersion: 2, priority: 40}),
        registerCandidate({layoutId: 'workbench.invalid', pluginId: 'workbench-duplicate', priority: 40}),
        registerCandidate({layoutId: 'shared', pluginId: 'reports-shared', sceneId: 'reports', interfaceVersion: 2}),
        registerCandidate({layoutId: 'reports.fast', pluginId: 'reports-fast', sceneId: 'reports', interfaceVersion: 2, priority: 40}),
        {
            id: 'scene-contributor',
            version: '0.1.0',
            requires: ['layout'],
            provides: [],
            activate(context) {
                context.on(layoutResolvedKey, async ({sceneId}) => {
                    await new Promise(resolve => setTimeout(resolve, 5));
                    contributed.push([sceneId, context.layout.resolveLayout(sceneId)]);
                });
            },
        },
    ]);
    t.after(() => startup.stop());
    const layout = startup.get('layout');
    assert.throws(() => layout.resolveLayout('workbench'), /has not been resolved/);
    const pending = layout.prepareStartup();
    assert.equal(layout.prepareStartup(), pending);
    await pending;

    assert.deepEqual(contributed, []);
    assert.throws(() => layout.resolveLayout('workbench'), /has not been resolved/);
    const visit = new AbortController();
    await layout.openLayout('workbench', {signal: visit.signal});
    assert.throws(() => layout.resolveLayout('reports'), /has not been resolved/);
    await layout.openLayout('reports', {signal: visit.signal});
    assert.deepEqual(contributed.map(([sceneId, api]) => [sceneId, api.layoutId]), [
        ['workbench', 'workbench.default'],
        ['reports', 'shared'],
    ]);
    for (const [sceneId, api] of contributed) assert.equal(api, layout.resolveLayout(sceneId));
    assert.deepEqual(layout.getDiagnostics().map(entry => entry.reason ?? entry.code), [
        'invalid-candidate', 'duplicate-layout', 'default', 'configured',
    ]);
});

test('omitting an entire scene leaves the installed scenes available', async t => {
    const runtime = await createAppRuntime([
        createLayoutDispatcherPlugin({scenes: {workbench, reports}}),
        registerCandidate({...workbench.fallback, fallback: true}),
    ]);
    t.after(() => runtime.stop());
    const layout = runtime.get('layout');
    await layout.prepareStartup();
    const {signal} = new AbortController();
    await assert.rejects(layout.openLayout('reports', {signal}), /requires exactly one built-in layout/);
    assert.equal((await layout.openLayout('workbench', {signal})).layoutId, workbench.fallback.layoutId);
});

test('a failed scene notification releases its regions and layout while the mounted application stays available', async () => {
    const actions = [];
    const regions = createWorkbenchRegionRegistry();
    let fail = true;
    const runtime = await createAppRuntime([
        createLayoutDispatcherPlugin({scenes: {workbench}}),
        registerCandidate({
            ...workbench.fallback, fallback: true,
            create: () => ({
                api: {layoutId: workbench.fallback.layoutId, registerRegion: regions.registerRegion},
                validateRegions: regions.validateRegions,
                dispose() {
                    assert.equal(regions.getSnapshot().logo, undefined);
                    actions.push('layout disposed');
                },
            }),
        }),
        {
            id: 'failing-contributor',
            version: '0.1.0',
            requires: ['layout'],
            provides: [],
            activate(context) {
                context.onDispose(context.on(layoutResolvedKey, async opened => {
                    const region = opened.layout.registerRegion('logo', {id: 'brand', View: () => null});
                    opened.onDispose(() => {
                        region.dispose();
                        actions.push('region disposed');
                    });
                    await Promise.resolve();
                    if (fail) throw new Error('registration failed');
                }));
            },
        },
        {
            id: 'ui',
            version: '0.1.0',
            requires: [],
            provides: ['ui'],
            activate(context) {
                context.provide('ui', {mount: () => actions.push('mounted')});
            },
        },
    ]);
    const layout = runtime.get('layout');
    await mountAppRuntime(runtime, {});
    assert.deepEqual(actions, ['mounted']);
    await assert.rejects(layout.openLayout('workbench', {signal: new AbortController().signal}), /layout\/resolved.*failed/);
    assert.deepEqual(actions, ['mounted', 'region disposed', 'layout disposed']);
    assert.throws(() => layout.resolveLayout('workbench'), /has not been resolved/);
    fail = false;
    const visit = new AbortController();
    const opened = await layout.openLayout('workbench', {signal: visit.signal});
    assert.equal(opened, layout.resolveLayout('workbench'));
    visit.abort();
    await runtime.stop();
    assert.deepEqual(actions.slice(3), ['region disposed', 'layout disposed']);
});

test('each project uses its own rule, instance and lifetime, including overlapping requests', async t => {
    t.mock.method(console, 'warn', () => {});
    const editor = {interfaceVersion: 1, fallback: {layoutId: 'editor.float', pluginId: 'float'}};
    const projects = [];
    const disposed = [];
    let finishSlow;
    const runtime = await createAppRuntime([
        createLayoutDispatcherPlugin({scenes: {editor}, layouts: {editor: ({projectId}) =>
            projectId === 'classic' ? editor.fallback.layoutId : 'editor.columns'}}),
        registerCandidate({...editor.fallback, sceneId: 'editor', fallback: true}),
        registerCandidate({sceneId: 'editor', layoutId: 'editor.columns', pluginId: 'columns', async create({projectId}) {
            projects.push(projectId);
            if (projectId === 'slow') await new Promise(resolve => { finishSlow = resolve; });
            return {api: {layoutId: 'editor.columns', projectId}, dispose: () => disposed.push(projectId)};
        }}),
    ]);
    t.after(() => runtime.stop());
    const layouts = runtime.get('layout');
    await layouts.prepareStartup();
    const slow = new AbortController();
    const pending = layouts.openLayout('editor', {projectId: 'slow', signal: slow.signal});
    slow.abort();
    const first = new AbortController();
    const columns = await layouts.openLayout('editor', {projectId: 'first', signal: first.signal});
    const classic = new AbortController();
    const fallback = await layouts.openLayout('editor', {projectId: 'classic', signal: classic.signal});
    assert.equal(fallback.layoutId, 'editor.float');
    assert.equal(columns.projectId, 'first');
    finishSlow();
    await assert.rejects(pending, {name: 'AbortError'});
    assert.deepEqual(disposed, ['slow']);
    classic.abort();
    assert.equal(layouts.resolveLayout('editor'), columns);
    await runtime.stopPlugin('columns');
    const next = await layouts.openLayout('editor', {projectId: 'second', signal: new AbortController().signal});
    assert.equal(next.layoutId, 'editor.float');
    first.abort();
    assert.deepEqual(disposed, ['slow', 'first']);
    assert.deepEqual(projects, ['slow', 'first']);
});

test('stopping the application cancels pending layout factories and releases their late result', async () => {
    let disposed = 0;
    const runtime = await createAppRuntime([
        createLayoutDispatcherPlugin({scenes: {workbench}}),
        registerCandidate({...workbench.fallback, fallback: true, async create({signal}) {
            await new Promise(resolve => signal.addEventListener('abort', resolve, {once: true}));
            return {api: {layoutId: workbench.fallback.layoutId}, dispose() { disposed++; }};
        }}),
    ]);
    const pending = runtime.get('layout').openLayout('workbench', {signal: new AbortController().signal});
    const cancelled = assert.rejects(pending, {name: 'AbortError'});
    await runtime.stop();
    await cancelled;
    assert.equal(disposed, 1);
});

test('unknown regions and both sides of a single-value conflict can be withdrawn', () => {
    const regions = createWorkbenchRegionRegistry();
    const first = regions.registerRegion('logo', {id: 'a', View: () => null});
    const second = regions.registerRegion('logo', {id: 'b', View: () => null});
    const unknown = regions.registerRegion('footer', {id: 'c', View: () => null});
    assert.equal(first.accepted, true);
    assert.equal(second.accepted, false);
    assert.equal(unknown.accepted, false);
    assert.equal(regions.getSnapshot().logo, undefined);
    assert.deepEqual(regions.validateRegions(), [
        {code: 'unknown-region', region: 'footer', contributionIds: ['c']},
        {code: 'region-conflict', region: 'logo', contributionIds: ['a', 'b']},
    ]);
    first.dispose();
    assert.equal(regions.getSnapshot().logo.id, 'b');
    second.dispose();
    unknown.dispose();
    assert.equal(regions.getSnapshot().logo, undefined);
    assert.deepEqual(regions.validateRegions(), []);
});
