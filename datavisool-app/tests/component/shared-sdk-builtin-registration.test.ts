/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, it, vi} from 'vitest';

vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {} removeEventListener() {} postMessage() {} terminate() {}
    }, configurable: true});
});

import {createBaseTextPlugin} from '@/plugins/components/base-text/plugin.ts';
import {registerBaseButton} from './support/baseButtonDefinition.ts';
import {registerBuiltinPlugin} from './support/builtinComponentDefinition.ts';
import {withServiceLookup} from './support/pluginContextFixture.ts';
import {createRuntimeWithNavigation} from './support/sceneNavigationFixture.ts';

it('registers canvas, chart, and map plugins together', async () => {
    const runtime = createRuntimeWithNavigation();
    try {
        registerBaseButton(runtime.registry);
        await createBaseTextPlugin().activate(withServiceLookup({
            designerLayerRenderers: runtime.registry,
            onStop: vi.fn(),
            onDispose: vi.fn(),
        }) as never);
        registerBuiltinPlugin('antd-pie', runtime.registry);
        registerBuiltinPlugin('echarts', runtime.registry);
        registerBuiltinPlugin('a-map', runtime.registry);
        registerBuiltinPlugin('maplibre-gis', runtime.registry);
        for (const key of ['BaseText', 'BaseButton', 'AntdPie', 'ECharts', 'AMap', 'MapLibreGis']) {
            expect(runtime.registry.definitions[key]?.getBaseInfo().compKey).toBe(key);
            expect(runtime.registry.readReactDefinition(key)?.loadView).toBeTypeOf('function');
        }
    } finally {
        runtime.dispose();
    }
});

it('creates chart configs with the registered type and matching name', () => {
    const runtime = createRuntimeWithNavigation();
    try {
        for (const id of ['antd-group-rose', 'antd-word-cloud', 'antd-step-line', 'antd-base-area'])
            registerBuiltinPlugin(id, runtime.registry);
        const definitions = runtime.registry.definitions;
        for (const [key, name] of [
            ['AntdGroupRose', 'Antd分组玫瑰图'],
            ['AntdWordCloud', 'Antd词云图'],
            ['AntdStepLine', '阶梯折线图'],
        ]) {
            const definition = definitions[key];
            expect(definition).toBeDefined();
            expect(definition.getInitConfig().base).toMatchObject({type: key, name});
        }
        expect(definitions.AntdBaseArea.getInitConfig().style.isPercent).toBe(false);
    } finally {
        runtime.dispose();
    }
});
