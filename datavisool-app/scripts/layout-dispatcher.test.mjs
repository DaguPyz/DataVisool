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

test('selects scenes independently, awaiting contributions to the same instances', async t => {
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

    assert.deepEqual(contributed.map(([sceneId, api]) => [sceneId, api.layoutId]), [
        ['workbench', 'workbench.default'],
        ['reports', 'shared'],
    ]);
    for (const [sceneId, api] of contributed) assert.equal(api, layout.resolveLayout(sceneId));
    assert.deepEqual(layout.getDiagnostics().map(entry => entry.reason ?? entry.code), [
        'invalid-candidate', 'duplicate-layout', 'default', 'configured',
    ]);
});

test('a failed startup notification withdraws the registered views and selected implementation without mounting UI', async () => {
    const actions = [];
    const regions = createWorkbenchRegionRegistry();
    let contextAfterStop;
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
                contextAfterStop = context;
                let region;
                context.onDispose(context.on(layoutResolvedKey, async ({sceneId}) => {
                    region = context.layout.resolveLayout(sceneId).registerRegion('logo', {id: 'brand', View: () => null});
                    await Promise.resolve();
                    throw new Error('registration failed');
                }));
                context.onDispose(() => {
                    region?.dispose();
                    actions.push('region disposed');
                });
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
    await assert.rejects(mountAppRuntime(runtime, {}), /layout\/resolved.*failed/);
    assert.deepEqual(actions, ['region disposed', 'layout disposed']);
    assert.throws(() => runtime.get('layout'), /not running/);
    assert.throws(() => layout.resolveLayout('workbench'), /has not been resolved/);
    await assert.rejects(contextAfterStop.emit(layoutResolvedKey, {sceneId: 'workbench'}), /no longer active/);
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
