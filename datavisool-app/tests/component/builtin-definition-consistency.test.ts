/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, it, vi} from 'vitest';

vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {} removeEventListener() {} postMessage() {} terminate() {}
    }, configurable: true});
});

import DesignerProjectView from '@/plugins/designer-runtime/internal/designer/loader/DesignerProjectView';
import {AbstractDesignerDefinition} from '@datavisool/sdk/core';
import {builtinProjectComponents} from '@/plugins/project-loading/builtinProjectComponents.ts';
import {DesignerMode} from '@datavisool/sdk/types';
import {createRuntimeWithNavigation} from './support/sceneNavigationFixture.ts';

it('registers each project-loaded chart and map under its own default component type', () => {
    const runtime = createRuntimeWithNavigation();
    try {
        const target = new DesignerProjectView(DesignerMode.EDIT, runtime);
        builtinProjectComponents.forEach(definition => target.registerBuiltinComponent(definition));
        const definitions = Object.entries(runtime.registry.definitions);
        expect(definitions.map(([key]) => key).sort()).toEqual(['AMap', 'ECharts', 'MapLibreGis']);
        const modules = {
            ...import.meta.glob('/src/comps/**/*.ts', {eager: true}),
        } as Record<string, {default?: any}>;
        const sourcesByType = new Map<string, string[]>();
        for (const [path, module] of Object.entries(modules)) {
            const Definition = module.default;
            if (!Definition || !AbstractDesignerDefinition.isPrototypeOf(Definition)) continue;
            const definition = new Definition();
            const type = typeof definition.getBaseInfo === "function" ? definition.getBaseInfo()?.compKey : undefined;
            if (type) sourcesByType.set(type, [...(sourcesByType.get(type) ?? []), path]);
        }
        expect([...sourcesByType].filter(([, paths]) => paths.length > 1)).toEqual([]);
        expect([...sourcesByType.keys()].sort()).toEqual(definitions.map(([key]) => key).sort());
        const mismatches = definitions.flatMap(([key, definition]) => {
            const baseInfo = definition.getBaseInfo();
            const config = definition.getInitConfig();
            return baseInfo.compKey !== key || config?.base?.type !== key
                ? [{key, registered: baseInfo.compKey, defaultType: config?.base?.type}]
                : [];
        });
        expect(mismatches).toEqual([]);
    } finally {
        runtime.dispose();
    }
});
