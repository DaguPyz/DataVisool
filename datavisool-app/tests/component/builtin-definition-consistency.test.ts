/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, it, vi} from 'vitest';

vi.hoisted(() => {
    if (!URL.createObjectURL) Object.defineProperty(URL, 'createObjectURL', {value: () => 'blob:test', configurable: true});
    if (!globalThis.Worker) Object.defineProperty(globalThis, 'Worker', {value: class {
        addEventListener() {} removeEventListener() {} postMessage() {} terminate() {}
    }, configurable: true});
});

import {builtinDefinition} from './support/builtinComponentDefinition.ts';

it.each([
    ['a-map', 'AMap', ['style']],
    ['maplibre-gis', 'MapLibreGis', ['base', 'map_base', 'sources', 'layers', 'camera', 'interaction', 'projection', 'light', 'sky', 'terrain', 'filter', 'theme']],
])('registers %s as a React plugin with the persisted type and original menu order', (plugin, type, menus) => {
    const definition = builtinDefinition(plugin);
    expect(definition.getBaseInfo().compKey).toBe(type);
    expect(definition.getInitConfig()?.base?.type).toBe(type);
    expect(definition.getMenuList().map(menu => menu.key)).toEqual(menus);
    expect(Object.keys(definition.getMenuToConfigContentMap())).toEqual(expect.arrayContaining(menus));
});
