/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {
    BaseInfo, ThemeConfig, DataConfig, AnimationConfig, FilterConfig,
    registerHostConfigPanel, registerHostConfigPanels,
} from '@datavisool/sdk/host';

const props = {controller: {}};
const missingBaseInfo = () => assert.throws(() => BaseInfo(props), /requires the editor host/);

test('single panel registrations restore the previous live owner and ignore repeated stale disposal', t => {
    const original = () => null;
    const replacement = () => null;
    const first = registerHostConfigPanel('BaseInfo', original);
    const second = registerHostConfigPanel('BaseInfo', replacement);
    t.after(() => { second(); first(); });
    assert.equal(BaseInfo(props).type, replacement);
    second();
    assert.equal(BaseInfo(props).type, original);
    const third = registerHostConfigPanel('BaseInfo', replacement);
    t.after(third);
    second();
    assert.equal(BaseInfo(props).type, replacement);
    third();
    first();
    missingBaseInfo();
});

test('equal component functions still have separate registration lifetimes and can be withdrawn out of order', t => {
    const panel = () => null;
    const top = () => null;
    const first = registerHostConfigPanel('BaseInfo', panel);
    const second = registerHostConfigPanel('BaseInfo', panel);
    const third = registerHostConfigPanel('BaseInfo', top);
    t.after(() => { third(); second(); first(); });
    first();
    assert.equal(BaseInfo(props).type, top);
    third();
    assert.equal(BaseInfo(props).type, panel);
    first();
    assert.equal(BaseInfo(props).type, panel);
    second();
    missingBaseInfo();
});

test('partial panel batches preserve other keys and withdraw only their own entries', t => {
    const theme = () => null;
    const base = () => null;
    const removeTheme = registerHostConfigPanels({ThemeConfig: theme});
    const removeBase = registerHostConfigPanels({BaseInfo: base});
    t.after(() => { removeBase(); removeTheme(); });
    assert.equal(ThemeConfig(props).type, theme);
    assert.equal(BaseInfo(props).type, base);
    removeBase();
    missingBaseInfo();
    assert.equal(ThemeConfig(props).type, theme);
});

test('the original five-panel batch remains supported', t => {
    const panels = {
        BaseInfo: () => null,
        ThemeConfig: () => null,
        DataConfig: () => null,
        AnimationConfig: () => null,
        FilterConfig: () => null,
    };
    const remove = registerHostConfigPanels(panels);
    t.after(remove);
    for (const [key, render] of Object.entries({BaseInfo, ThemeConfig, DataConfig, AnimationConfig, FilterConfig})) {
        assert.equal(render(props).type, panels[key]);
    }
    remove();
    missingBaseInfo();
});

test('runtime stop withdraws registered panels and a captured capability rejects late registrations', async t => {
    const vite = await createServer({
        configFile: false,
        root: fileURLToPath(new URL('..', import.meta.url)),
        cacheDir: 'node_modules/.vite-host-config-panels',
        resolve: {alias: {'@': fileURLToPath(new URL('../src', import.meta.url))}},
        server: {middlewareMode: true, ws: false, watch: null},
        optimizeDeps: {noDiscovery: true},
        ssr: {
            // Use the same SDK panel registry as the assertions and transform Lodash's CommonJS exports.
            external: ['@datavisool/sdk'],
            noExternal: ['lodash'],
            optimizeDeps: {include: ['lodash']},
        },
    });
    t.after(() => vite.close());
    const {Visloom} = await vite.ssrLoadModule('/src/visloom/index.ts');
    const {createDesignerRuntimePlugin} = await vite.ssrLoadModule('/src/plugins/designer-runtime/designerRuntimePlugin.ts');
    const {createDataSourcePlugin} = await vite.ssrLoadModule('/src/plugins/data-source/dataSourcePlugin.tsx');
    const {createBlueprintRuntimePlugin} = await vite.ssrLoadModule('/src/plugins/blueprint-runtime/blueprintRuntimePlugin.ts');
    const {createI18nPlugin} = await vite.ssrLoadModule('/src/plugins/i18n/i18nPlugin.ts');
    const application = new Visloom();
    const hostServices = {
        id: 'test-host-services',
        version: '0.1.0',
        requires: [],
        provides: ['backendRequest', 'globalMessage'],
        activate(context) {
            const unexpectedRequest = async path => assert.fail(`Unexpected backend request to ${path}`);
            context.provide('backendRequest', {
                get: unexpectedRequest,
                post: unexpectedRequest,
                getOrThrow: unexpectedRequest,
                postOrThrow: unexpectedRequest,
                upload: unexpectedRequest,
            });
            const notify = async () => {};
            context.provide('globalMessage', {
                open: () => 'test-message',
                destroy() {},
                success: notify,
                error: notify,
                info: notify,
                warning: notify,
            });
        },
    };
    await application.start([hostServices, createI18nPlugin(), createBlueprintRuntimePlugin(), createDataSourcePlugin(), createDesignerRuntimePlugin()]);
    const runtime = application.get('designerRuntime');
    const panel = () => null;
    let unregister;
    try {
        unregister = runtime.registerHostConfigPanels({BaseInfo: panel});
        assert.equal(BaseInfo(props).type, panel);
    } finally {
        await application.stop();
    }
    missingBaseInfo();
    assert.throws(() => runtime.registerHostConfigPanels({BaseInfo: panel}), {name: 'AbortError'});
    unregister();
});
