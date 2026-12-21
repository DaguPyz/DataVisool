/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page, type WebSocketRoute} from '@playwright/test';
import type {DataConfigType} from '@datavisool/sdk/types';
import type {Map as MapLibreMap} from 'maplibre-gl';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';
import {communicationBlueprint, connectionButton} from './fixtures/transport-blueprint';
import {measureRedMesh, routeLocalComponentAssets} from './fixtures/component-assets';
import {glb} from './fixtures/triangle-model';

const editingProject = {canvasManager: {width: 840, height: 480, adaptationType: 'none'}};
const publishedProject = {canvasManager: {width: 960, height: 540, adaptationType: 'none'}};
const blueprintRuntimeProject = {
    canvasManager: {width: 840, height: 480, adaptationType: 'none'},
    layerManager: {
        layerHeader: 'graph-target',
        layerTail: 'graph-target',
        layerConfigs: {
            'graph-target': {
                id: 'graph-target', name: '蓝图目标图层', type: 'BaseColorBlock',
                width: 200, height: 100, x: 100, y: 100, order: 1,
            },
        },
        elemConfigs: {
            'graph-target': {
                base: {id: 'graph-target', name: '蓝图目标图层', type: 'BaseColorBlock'},
                style: {background: '#009DFF33', borderRadius: 0, borderWidth: 0, borderColor: '#74747400', borderStyle: 'none'},
                filter: {enable: false, blur: 0, brightness: 1, contrast: 1, opacity: 1, saturate: 1, hueRotate: 0},
            },
        },
    },
    bluePrintManager: [{
        pageId: 'runtime-graph-page',
        pageName: '运行测试',
        bpNodeLayoutMap: {
            'graph-global': {id: 'graph-global', type: 'BPGlobalNode', position: {x: 0, y: 0}},
            'graph-global-logic': {id: 'graph-global-logic', type: 'BPLogicalProcessNode', position: {x: 200, y: 0}},
            'graph-visible': {id: 'graph-visible', type: 'BPVisibleNode', position: {x: 400, y: 0}},
            'graph-timer': {id: 'graph-timer', type: 'BPTimerNode', position: {x: 0, y: 200}},
            'graph-timer-logic': {id: 'graph-timer-logic', type: 'BPLogicalProcessNode', position: {x: 200, y: 200}},
        },
        bpNodeConfigMap: {
            'graph-global': {id: 'graph-global', type: 'BPGlobalNode', name: '全局'},
            'graph-global-logic': {id: 'graph-global-logic', type: 'BPLogicalProcessNode', handler: '() => []'},
            'graph-visible': {id: 'graph-visible', type: 'BPVisibleNode', nodeConfig: {nodeIds: ['graph-target']}},
            'graph-timer': {id: 'graph-timer', type: 'BPTimerNode', interval: 0.1, loop: true},
            'graph-timer-logic': {
                id: 'graph-timer-logic',
                type: 'BPLogicalProcessNode',
                handler: '() => { globalThis.__bpGraphTimerRuns = (globalThis.__bpGraphTimerRuns || 0) + 1; return []; }',
            },
        },
        bpAPMap: {
            'graph-global:allLoaded:1': ['graph-global-logic:execute:0'],
            'graph-global-logic:afterExecute:1': ['graph-visible:changeVisible:0'],
            'graph-timer:scheduledExecute:1': ['graph-timer-logic:execute:0'],
        },
        bpAPLineMap: {},
        bpLines: {},
    }],
};
const blueprintPopupRuntimeProject = {
    ...blueprintRuntimeProject,
    bluePrintManager: blueprintRuntimeProject.bluePrintManager.map(page => ({
        ...page,
        bpNodeLayoutMap: {
            ...page.bpNodeLayoutMap,
            'graph-popup': {id: 'graph-popup', type: 'BPPopupBoxNode', position: {x: 600, y: 0}},
        },
        bpNodeConfigMap: {
            ...page.bpNodeConfigMap,
            'graph-popup': {
                id: 'graph-popup', type: 'BPPopupBoxNode', nodeId: 'graph-target',
                title: '蓝图弹框', titleColor: '#ffffff', background: '#1f1f1f',
            },
        },
        bpAPMap: {
            ...page.bpAPMap,
            'graph-global:allLoaded:1': [...(page.bpAPMap['graph-global:allLoaded:1'] ?? []), 'graph-popup:open:0'],
        },
    })),
};
const projectViewTimeout = 20_000;

test.setTimeout(60_000);

function navigate(page: Page, path: string) {
    return page.evaluate(async to => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const application = await startApplication();
        await application.get('router').navigate(to);
    }, path);
}

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'designer-fixture', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => {
        const {pathname} = new URL(route.request().url());
        let data: unknown = [];
        if (pathname.startsWith('/api/project/getProjectData/')) {
            const id = pathname.split('/').at(-1);
            data = {id, name: `项目 ${id}`, dataJson: JSON.stringify(editingProject)};
        } else if (pathname === '/api/release/getReleaseInfo/published') {
            data = {encrypt: false};
        } else if (pathname === '/api/release/getReleaseData') {
            data = {
                name: '发布项目',
                dataJson: JSON.stringify({
                    projectJson: JSON.stringify(publishedProject),
                    fonts: [], dynamicScripts: [], components: [],
                }),
            };
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
});

for (const view of [
    {plugin: 'project-preview', omit: ['release-access', 'release-project-loader'], path: '/preview?id=fixture', routeId: 'legacy:preview',
        request: '**/api/project/getProjectData/fixture', canvas: '.datavisool-project-view', width: '840px'},
    {plugin: 'release-access', omit: ['project-preview', 'preview-project-loader'], path: `/release/${Buffer.from('published').toString('base64')}`, routeId: 'legacy:release',
        request: '**/api/release/getReleaseData', canvas: '.datavisool-project-release', width: '960px'},
]) {
    test(`${view.plugin} 可单独注册并打开原地址`, async ({page}) => {
        await page.route('**/src/index.tsx', route => route.abort());
        await page.goto(view.path);
        if (view.plugin === 'release-access') await page.evaluate(() => localStorage.removeItem('DATAVISOOL_USER_INFO'));

        const requested = page.waitForRequest(view.request);
        const matches = await page.evaluate(async omit => {
            const {createAppPlugins} = await import(/* @vite-ignore */ '/src/bootstrap/appPlugins.ts');
            const {createAppRuntime, mountAppRuntime} = await import(/* @vite-ignore */ '/src/bootstrap/createAppRuntime.ts');
            const plugins = createAppPlugins().filter(({id}: {id: string}) => !omit.includes(id));
            const runtime = await createAppRuntime(plugins);
            await mountAppRuntime(runtime, document.getElementById('root')!);
            return runtime.get('router').getLocation().matchedRouteIds;
        }, view.omit);

        expect(matches).toContain(view.routeId);
        const request = await requested;
        if (view.plugin === 'project-preview') expect(request.headers().authorization).toBe('Bearer fixture-token');
        else expect(request.postDataJSON()).toEqual({id: 'published', password: null});
        await expect(page.locator(view.canvas)).toHaveCSS('width', view.width, {timeout: projectViewTimeout});
    });
}

test('主编辑器、预览和发布沿用各自的数据来源及运行模式', async ({page}) => {
    await page.goto('/designer?id=fixture');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await expect(page.getByRole('group', {name: '画布缩放'})).toBeVisible();
    await expect(page).toHaveTitle('项目 fixture');
    await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.mode)).toBe('0');

    await navigate(page, '/preview?id=fixture');
    await expect(page.locator('.datavisool-project-view')).toHaveCSS('width', '840px', {timeout: projectViewTimeout});
    await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.mode)).toBe('1');
    expect(await page.evaluate(() => Boolean(window.DATAVISOOL_ENV.editorLoader))).toBe(false);

    const releaseRequest = page.waitForRequest('**/api/release/getReleaseData');
    await navigate(page, `/release/${Buffer.from('published').toString('base64')}`);
    expect((await releaseRequest).postDataJSON()).toEqual({id: 'published', password: null});
    await expect(page.locator('.datavisool-project-release')).toHaveCSS('width', '960px', {timeout: projectViewTimeout});
    await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.mode)).toBe('2');
});

test('历史 ThreeModel 预览保留鼠标与触摸交互，关闭交互后仍可自动旋转', async ({page, context, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const base = {id: 'viewer', name: '3D模型', type: 'ThreeModel'};
    await page.route('**/api/project/getProjectData/viewer-*', route => {
        const id = new URL(route.request().url()).pathname.split('/').at(-1)!;
        const controls = {interactive: id === 'viewer-manual', autoRotate: true,
            autoRotateSpeed: id === 'viewer-auto' ? 15 : 0, enableDamping: false};
        const dataJson = JSON.stringify({...editingProject, layerManager: {
            layerHeader: 'viewer', layerTail: 'viewer',
            layerConfigs: {viewer: {...base, x: 50, y: 50, width: 400, height: 300, order: 1}},
            elemConfigs: {viewer: {base, style: {
                source: {url: 'https://threejs.org/examples/models/gltf/Parrot.glb', format: 'glb'},
                camera: {position: [0, 0, 3], target: [0, 0, 0], controls}, display: {autoCenter: true},
            }}},
        }});
        return route.fulfill({json: {code: 200, msg: '', data: {id, name: '模型', dataJson}}});
    });
    const canvas = page.locator('.datavisool-project-view canvas');
    const open = async (mode: string) => {
        await page.goto('/preview?id=viewer-' + mode);
        await expect(canvas).toBeVisible({timeout: projectViewTimeout});
        await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 15000}).toBeGreaterThan(100);
        return measureRedMesh(canvas);
    };
    const manual = await open('manual');
    await canvas.hover();
    await page.mouse.wheel(0, -100);
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels).toBeGreaterThan(manual.pixels * 1.05);
    const enlarged = await measureRedMesh(canvas);
    const box = (await canvas.boundingBox())!;
    const drag = async (button: 'left' | 'right', dx: number) => {
        await page.mouse.move(box.x + 200, box.y + 150);
        await page.mouse.down({button});
        await page.mouse.move(box.x + 200 + dx, box.y + 150, {steps: 4});
        await page.mouse.up({button});
    };
    await drag('right', 35);
    await expect.poll(async () => (await measureRedMesh(canvas)).centerX).toBeGreaterThan(enlarged.centerX! + 5);
    await drag('left', 50);
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels).toBeLessThan(enlarged.pixels * 0.8);
    // 单指反向拖动，恢复先前的观察角度。
    for (const [type, x] of [['pointerdown', 250], ['pointermove', 200], ['pointerup', 200]] as const) {
        await canvas.dispatchEvent(type, {pointerType: 'touch', pointerId: 1, clientX: box.x + x, clientY: box.y + 150});
    }
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels).toBeGreaterThan(enlarged.pixels * 0.9);

    const locked = await open('locked');
    await drag('left', 50);
    await page.mouse.wheel(0, -100);
    expect((await measureRedMesh(canvas, 5)).pixels).toBe(locked.pixels);
    await open('auto');
    await expect.poll(async () => (await measureRedMesh(canvas, 20)).movement, {timeout: 12000}).toBeGreaterThan(3);
});

test('高德地图随当前画布缩放并在切换到原尺寸时恢复', async ({page}) => {
    await page.setViewportSize({width: 800, height: 600});
    await page.addInitScript(() => { Reflect.set(window, 'AMap', {}); });
    const project = {
        canvasManager: {width: 1000, height: 800, adaptationType: 'full-screen'},
        layerManager: {
            layerHeader: 'amap', layerTail: 'amap',
            layerConfigs: {amap: {id: 'amap', name: '地图', type: 'AMap', width: 200, height: 100, x: 10, y: 10, order: 1}},
            elemConfigs: {amap: {
                base: {id: 'amap', name: '地图', type: 'AMap'},
                style: {
                    key: 'fixture', securityJsCode: 'fixture',
                    customCode: '() => ({destroy() { globalThis.amapDestroyed = (globalThis.amapDestroyed ?? 0) + 1; }})',
                },
            }},
        },
    };
    await page.route('**/api/project/getProjectData/scaled-map', route => route.fulfill({json: {
        code: 200, msg: '', data: {id: 'scaled-map', name: '地图缩放', dataJson: JSON.stringify(project)},
    }}));
    await page.route('**/api/release/getReleaseData', route => route.fulfill({json: {
        code: 200, msg: '', data: {name: '原尺寸地图', dataJson: JSON.stringify({
            projectJson: JSON.stringify({...project, canvasManager: {...project.canvasManager, adaptationType: 'none'}}),
            fonts: [], dynamicScripts: [], components: [],
        })},
    }}));

    await page.goto('/designer?id=scaled-map');
    await expect(page.locator('#designer-ds-content .a-map')).toBeAttached({timeout: projectViewTimeout});
    const zoom = page.getByRole('textbox', {name: '缩放百分比'});
    await zoom.focus();
    await zoom.fill('50');
    await zoom.press('Enter');
    await expect(page.locator('#designer-ds-content .a-map')).toHaveCSS('width', '100px');
    await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        (await startApplication()).get('editorCanvas').select(['amap'], 'canvas', {kind: 'inspect', id: 'amap'});
    });
    await expect(page.locator('#datavisool-config-panel[data-config-menu="style"] .datavisool-gui').first()).toBeVisible();
    await expect(page.locator('#datavisool-config-panel .component-info-deprecated')).toHaveText('该组件已过时，不再维护，将在未来版本中移除。');

    await navigate(page, '/preview?id=scaled-map');
    const previewMap = page.locator('.datavisool-project-view .a-map');
    await expect(previewMap).toHaveCSS('width', '160px', {timeout: projectViewTimeout});
    await expect(previewMap).toHaveCSS('height', '75px');
    await expect.poll(async () => {
        const bounds = await previewMap.boundingBox();
        return bounds && {width: Math.round(bounds.width), height: Math.round(bounds.height)};
    }).toEqual({width: 160, height: 75});

    await navigate(page, `/release/${Buffer.from('published').toString('base64')}`);
    const releasedMap = page.locator('.datavisool-project-release .a-map');
    await expect(releasedMap).toHaveCSS('width', '200px', {timeout: projectViewTimeout});
    await expect(releasedMap).toHaveCSS('height', '100px');
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'amapDestroyed'))).toBe(2);
});

test('高德地图 SDK 晚到时不创建已经离开的画布，重新进入后可渲染并释放', async ({page}) => {
    await page.addInitScript(() => {
        Reflect.set(window, 'amapLifecycle', {loaded: false, created: 0, destroyed: 0, detached: 0});
    });
    const mapProject = {
        canvasManager: {width: 960, height: 540, adaptationType: 'none'},
        layerManager: {
            layerHeader: 'delayed-amap', layerTail: 'delayed-amap',
            layerConfigs: {
                'delayed-amap': {id: 'delayed-amap', name: '异步地图', type: 'AMap', width: 320, height: 180, x: 0, y: 0, order: 1},
            },
            elemConfigs: {
                'delayed-amap': {
                    base: {id: 'delayed-amap', name: '异步地图', type: 'AMap'},
                    style: {
                        key: 'fixture', securityJsCode: 'fixture',
                        customCode: '(container) => { const state = globalThis.amapLifecycle; state.created++; '
                            + 'if (!container.isConnected) state.detached++; return {destroy() { state.destroyed++; }}; }',
                    },
                },
            },
        },
    };
    const plainProject = {canvasManager: {width: 960, height: 540, adaptationType: 'none'}};
    for (const [id, data] of [['delayed-amap', mapProject], ['amap-clean-scene', plainProject]] as const) {
        await page.route(`**/api/project/getProjectData/${id}`, route => route.fulfill({json: {
            code: 200, msg: '', data: {id, name: String(id), dataJson: JSON.stringify(data)},
        }}));
    }
    await page.route('https://webapi.amap.com/maps?*', route => route.fulfill({
        contentType: 'application/javascript', body: 'window.AMap = {}; window.___onAPILoaded();',
    }));
    let finishLoading!: () => void;
    const pendingSDK = new Promise<void>(resolve => { finishLoading = resolve; });
    await page.route('https://webapi.amap.com/loca?*', async route => {
        await pendingSDK;
        await route.fulfill({contentType: 'application/javascript', body: 'window.amapLifecycle.loaded = true;'});
    });
    const state = () => page.evaluate(() => Reflect.get(window, 'amapLifecycle'));
    try {
        const sdk = page.waitForRequest('https://webapi.amap.com/loca?*');
        await page.goto('/preview?id=delayed-amap');
        await sdk;
        await expect(page.locator('.a-map')).toHaveCount(1);
        await navigate(page, '/preview?id=amap-clean-scene');
        await expect(page.locator('.a-map')).toHaveCount(0);
        finishLoading();
        await expect.poll(state).toEqual({loaded: true, created: 0, destroyed: 0, detached: 0});

        await navigate(page, '/preview?id=delayed-amap');
        await expect.poll(state).toEqual({loaded: true, created: 1, destroyed: 0, detached: 0});
        await navigate(page, '/preview?id=amap-clean-scene');
        await expect.poll(state).toEqual({loaded: true, created: 1, destroyed: 1, detached: 0});
    } finally {
        finishLoading();
    }
});

test('MapLibre 地图插件打开已有配置、转发蓝图事件并释放地图', async ({page}) => {
    const id = 'saved-maplibre';
    const base = {id, name: '已有 GIS 地图', type: 'MapLibreGis'};
    const events = ['loaded', 'click'];
    const project = {
        ...editingProject,
        layerManager: {
            layerHeader: id, layerTail: id,
            layerConfigs: {[id]: {...base, x: 80, y: 80, width: 420, height: 280, order: 1}},
            elemConfigs: {[id]: {
                base,
                style: {
                    base: {styleUrl: '/fixture-map/style.json'},
                    sources: [], layers: [],
                },
            }},
        },
        bluePrintManager: [{
            pageId: 'map-events', pageName: '地图事件',
            bpNodeLayoutMap: Object.fromEntries(events.map(event => [event, {
                id: event, type: 'BPLogicalProcessNode', position: {x: 0, y: 0},
            }])),
            bpNodeConfigMap: Object.fromEntries(events.map(event => [event, {
                id: event, type: 'BPLogicalProcessNode',
                handler: `payload => { globalThis.mapEvents ??= []; globalThis.mapEvents.push(['${event}', payload.base?.type ?? payload.lngLat?.lng]); return []; }`,
            }])),
            bpAPMap: Object.fromEntries(events.map(event => [`${id}:${event}:1`, [`${event}:execute:0`]])),
            bpAPLineMap: {}, bpLines: {},
        }],
    };
    await page.route('**/fixture-map/style.json', route => route.fulfill({
        json: {version: 8, sources: {}, layers: [{id: 'base', type: 'background', paint: {'background-color': '#253448'}}]},
    }));
    await page.route('**/api/project/getProjectData/maplibre-plugin-project', route => route.fulfill({
        json: {code: 200, msg: '', data: {id: 'maplibre-plugin-project', name: base.name, dataJson: JSON.stringify(project)}},
    }));

    await page.goto('/designer?id=maplibre-plugin-project');
    const editorMap = page.locator(`#designer-ds-content #${id} .maplibregl-canvas`);
    await expect(editorMap).toBeAttached({timeout: projectViewTimeout});
    await page.evaluate(async layerId => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        (await startApplication()).get('editorCanvas').select([layerId], 'canvas', {kind: 'inspect', id: layerId});
    }, id);
    await page.getByRole('button', {name: '数据源', exact: true}).click();
    await expect(page.locator('#datavisool-config-panel')).toHaveAttribute('data-config-menu', 'sources');
    await expect(page.locator('#datavisool-config-panel .component-info-deprecated')).toHaveText('该组件已过时，不再维护，将在未来版本中移除。');
    await expect(page.locator('#datavisool-config-panel').getByRole('button', {name: '新增数据源'})).toBeVisible();

    await navigate(page, '/preview?id=maplibre-plugin-project');
    const previewMap = page.locator(`.datavisool-project-view #${id} .maplibregl-canvas`);
    const readEvents = () => page.evaluate(() => Reflect.get(window, 'mapEvents') ?? []);
    await expect.poll(readEvents, {timeout: projectViewTimeout}).toEqual([['loaded', 'MapLibreGis']]);
    await previewMap.click();
    await expect.poll(readEvents).toEqual([['loaded', 'MapLibreGis'], ['click', expect.any(Number)]]);

    await page.evaluate(async layerId => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const controller = window.DATAVISOOL_ENV.currentManager?.layerManager.controllers[layerId] as unknown as {
            getMap(): MapLibreMap;
        };
        if (Object.getPrototypeOf(controller) !== Object.prototype) throw new Error('Expected a React instance handle');
        controller.getMap().once('remove', () => Reflect.set(window, 'mapRemoved', true));
        await (await startApplication()).stopPlugin('maplibre-gis');
    }, id);
    await expect(previewMap).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, 'mapRemoved'))).toBe(true);
});

test('分组插件渲染已有项目的分组，编辑器可解组和撤销', async ({page}) => {
    const child = blueprintRuntimeProject.layerManager.layerConfigs['graph-target'];
    const childConfig = blueprintRuntimeProject.layerManager.elemConfigs['graph-target'];
    const events = ['loaded', 'click'];
    const project = {
        ...editingProject,
        layerManager: {
            layerHeader: 'saved-group',
            layerTail: 'saved-group',
            layerConfigs: {
                'saved-group': {id: 'saved-group', type: 'group', name: '已有分组', childHeader: child.id, childTail: 'second'},
                [child.id]: {...child, pid: 'saved-group', next: 'second'},
                second: {...child, id: 'second', pid: 'saved-group', prev: child.id, x: 330},
            },
            elemConfigs: {
                'saved-group': {
                    base: {id: 'saved-group', type: 'group', name: '已有分组'},
                    filter: {...childConfig.filter, enable: true, brightness: 0.8},
                },
                [child.id]: childConfig,
                second: {...childConfig, base: {...childConfig.base, id: 'second'}},
            },
        },
        bluePrintManager: [{
            pageId: 'group-events',
            pageName: '分组事件',
            bpNodeLayoutMap: Object.fromEntries(events.map(event => [event, {
                id: event, type: 'BPLogicalProcessNode', position: {x: 0, y: 0},
            }])),
            bpNodeConfigMap: Object.fromEntries(events.map(event => [event, {
                id: event,
                type: 'BPLogicalProcessNode',
                handler: `() => { globalThis.groupEvents ??= []; globalThis.groupEvents.push('${event}'); return []; }`,
            }])),
            bpAPMap: Object.fromEntries(events.map(event => [`saved-group:${event}:1`, [`${event}:execute:0`]])),
            bpAPLineMap: {},
            bpLines: {},
        }],
    };
    await page.route('**/api/project/getProjectData/saved-group-project', route =>
        route.fulfill({json: {code: 200, msg: '', data: {id: 'saved-group-project', name: '分组项目', dataJson: JSON.stringify(project)}}}));
    await page.route('**/api/release/getReleaseData', route =>
        route.fulfill({json: {code: 200, msg: '', data: {name: '分组发布版', dataJson: JSON.stringify({
            projectJson: JSON.stringify(project), fonts: [], dynamicScripts: [], components: [],
        })}}}));

    await page.goto('/designer?id=saved-group-project');
    const group = page.locator('.component-group');
    const children = group.locator('#graph-target, #second');
    await expect(children).toHaveCount(2, {timeout: projectViewTimeout});
    await expect(group).toHaveCSS('filter', /brightness\(0\.8\)/);

    await page.getByRole('button', {name: '图层', exact: true}).click();
    await page.locator('.layer-group .group-header').click();
    await page.keyboard.press('Meta+Shift+g');
    await expect(group).toHaveCount(0);
    await expect(page.locator('#designer-ds-content').locator('#graph-target, #second')).toHaveCount(2);
    await page.getByRole('toolbar', {name: '画布工具'}).getByRole('button', {name: '撤销', exact: true}).click();
    await expect(children).toHaveCount(2);
    await expect(group).toHaveCSS('filter', /brightness\(0\.8\)/);

    const readEvents = () => page.evaluate(() => (window as Window & {groupEvents?: string[]}).groupEvents ?? []);
    expect(await readEvents()).toEqual([]);
    await navigate(page, '/preview?id=saved-group-project');
    const previewChild = page.locator('.datavisool-project-view .component-group #graph-target');
    await expect(previewChild).toBeVisible();
    await expect.poll(readEvents).toEqual(['loaded']);
    await previewChild.click();
    await expect.poll(readEvents).toEqual(['loaded', 'click']);
    await navigate(page, `/release/${Buffer.from('published').toString('base64')}`);
    const releasedChild = page.locator('.datavisool-project-release #graph-target');
    await expect(page.locator('.datavisool-project-release .component-group #graph-target')).toBeVisible();
    await expect(group).toHaveCSS('filter', /brightness\(0\.8\)/);
    await expect.poll(readEvents).toEqual(['loaded', 'click', 'loaded']);

    await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        await (await startApplication()).stopPlugin('group-layer');
    });
    await expect(group).toHaveCount(0);
    await expect(releasedChild).toBeVisible();
});

test('引用大屏在编辑时显示保存值，预览和发布通过各自插件读取子屏数据', async ({page}) => {
    const project = (type: string, config: Record<string, unknown>) => ({
        ...editingProject,
        layerManager: {
            layerHeader: type, layerTail: type,
            layerConfigs: {[type]: {id: type, name: type, type, width: 240, height: 80, x: 0, y: 0}},
            elemConfigs: {[type]: {base: {id: type, name: type, type}, ...config}},
        },
    });
    const parent = project('ScreenReference', {style: {screenId: 'child'}});
    const child = project('BaseText', {data: {
        sourceType: 'database', value: '保存的文本',
        database: {targetDb: 'draft-db', runtimeDataSourceId: 'published-source', sql: 'select 1'},
    }});
    const queries: unknown[] = [];
    await page.route('**/api/project/getProjectData/*', route => {
        const id = new URL(route.request().url()).pathname.split('/').at(-1);
        return route.fulfill({json: {code: 200, msg: '', data: {id, name: id, dataJson: JSON.stringify(id === 'child' ? child : parent)}}});
    });
    await page.route('**/api/release/getReleaseData', route => {
        const {id} = route.request().postDataJSON();
        return route.fulfill({json: {code: 200, msg: '', data: {
            name: id, dataJson: JSON.stringify({projectJson: JSON.stringify(id === 'child' ? child : parent)}),
        }}});
    });
    for (const [path, value] of [['/api/db/executor/execute', '预览查询结果'], ['/api/release/executeDatabase', '发布查询结果']]) {
        await page.route(`**${path}`, route => {
            queries.push(route.request().postDataJSON());
            return route.fulfill({json: {code: 200, msg: '', data: value}});
        });
    }
    const text = page.locator('.base-text-component');
    await page.goto('/designer?id=parent');
    await expect(text).toHaveText('保存的文本', {timeout: projectViewTimeout});
    expect(queries).toEqual([]);
    await page.goto('/preview?id=parent');
    await expect(text).toHaveText('预览查询结果', {timeout: projectViewTimeout});
    await page.goto(`/release/${Buffer.from('published').toString('base64')}`);
    await expect(text).toHaveText('发布查询结果', {timeout: projectViewTimeout});
    expect(queries).toEqual([
        {id: 'draft-db', statement: Buffer.from('select 1').toString('base64')},
        {releaseId: 'child', runtimeDataSourceId: 'published-source', variables: {}, password: null},
    ]);
    await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        await (await startApplication()).stopPlugin('screen-reference');
    });
    await expect(text).toHaveCount(0);
    await expect(page.locator('.datavisool-project-release')).toBeVisible();
});

test('循环容器插件渲染旧项目中的循环项，停用时退出嵌套编辑并保留画布数据', async ({page}) => {
    const layer = (id: string, type: string, width: number, height: number) => ({
        id, type, name: id, x: 0, y: 0, width, height,
    });
    const rows = ['第一项', '第二项'];
    const nested = {
        canvasManager: {width: 120, height: 40},
        layerManager: {
            layerHeader: 'item', layerTail: 'item',
            layerConfigs: {item: layer('item', 'BaseText', 120, 40)},
            elemConfigs: {item: {
                base: {id: 'item', type: 'BaseText', name: 'item'},
                data: {sourceType: 'static', value: '模板内容', staticData: {value: '模板内容'}},
            }},
        },
    };
    const project = {
        ...editingProject,
        layerManager: {
            layerHeader: 'loop', layerTail: 'loop',
            layerConfigs: {loop: {...layer('loop', 'LoopContainer', 260, 150), name: '循环容器'}},
            elemConfigs: {loop: {
                base: {id: 'loop', type: 'LoopContainer', name: '循环容器'},
                data: {sourceType: 'static', value: rows, staticData: {value: rows}},
                managerData: nested,
            }},
        },
    };
    await page.route('**/api/project/getProjectData/saved-loop', route =>
        route.fulfill({json: {code: 200, msg: '', data: {id: 'saved-loop', name: '循环项目', dataJson: JSON.stringify(project)}}}));
    await page.route('**/api/release/getReleaseData', route =>
        route.fulfill({json: {code: 200, msg: '', data: {name: '循环项目发布版', dataJson: JSON.stringify({
            projectJson: JSON.stringify(project), fonts: [], dynamicScripts: [], components: [],
        })}}}));
    const slotText = page.locator('.loop-item .base-text-component');
    await page.goto('/preview?id=saved-loop');
    await expect(slotText).toHaveText(rows, {timeout: projectViewTimeout});
    await page.goto(`/release/${Buffer.from('published').toString('base64')}`);
    await expect(slotText).toHaveText(rows, {timeout: projectViewTimeout});
    await page.goto('/designer?id=saved-loop');
    await expect(slotText).toHaveText(rows, {timeout: projectViewTimeout});
    const canvas = page.locator('#designer-ds-content');
    const enterLoop = async () => {
        await canvas.locator('#loop').click({button: 'right'});
        await page.locator('.canvas-context-menu .context-menu-item').filter({hasText: '循环容器'}).click();
        await expect(canvas).toHaveClass(/canvas-transparent/);
        await expect(canvas.locator('#item')).toBeVisible();
    };
    await enterLoop();
    const changedBeforeReturn = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const scene = (await startApplication()).get('designerSession').readEditingScene();
        return Boolean(scene?.layers.rename('item', '返回后保留的模板'));
    });
    expect(changedBeforeReturn).toBe(true);
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '返回主项目', exact: true}).click();
    await expect(canvas).not.toHaveClass(/canvas-transparent/);
    await expect(slotText).toHaveText(rows);
    await enterLoop();

    const result = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        const scene = app.get('designerSession').readEditingScene();
        const restoredName = scene?.layers.read()?.layers.item?.name;
        const changed = Boolean(scene?.layers.rename('item', '改过的模板'));
        await app.stopPlugin('loop-container');
        return {restoredName, changed};
    });
    expect(result).toEqual({restoredName: '返回后保留的模板', changed: true});
    await expect(canvas).not.toHaveClass(/canvas-transparent/);
    await expect(canvas.locator('#loop')).toHaveCount(1);
    await expect(slotText).toHaveCount(0);

    const saving = page.waitForRequest('**/api/project/update');
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    const {dataJson} = (await saving).postDataJSON();
    const persisted = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(dataJson));
    expect(persisted.layerManager.elemConfigs.loop.managerData.layerManager.layerConfigs.item.name)
        .toBe('改过的模板');
});

test('旧版序列化蓝图仅在预览和发布执行，运行视图不加载编辑器会话且退出后停止定时器', async ({page}) => {
    const editorBlueprintUiRequests: string[] = [];
    const popupUiRequests: string[] = [];
    const pixiRequests: string[] = [];
    page.on('request', request => {
        const pathname = new URL(request.url()).pathname;
        if ((pathname.includes('/src/plugins/editor-blueprint/') && !pathname.endsWith('/editorBlueprintPlugin.tsx'))
            || (pathname.includes('/src/plugins/editor-blueprint-layout/') && !pathname.endsWith('/editorBlueprintLayoutPlugin.ts')))
            editorBlueprintUiRequests.push(pathname);
        if (/\/blueprint-node-popup-box\/(showModal|ModalRenderUtil)\.(ts|tsx)$/.test(pathname))
            popupUiRequests.push(pathname);
        if (/\/blueprint-node-[^/]+\/[^/]+NodeConfig\.tsx$/.test(pathname))
            editorBlueprintUiRequests.push(pathname);
        if (/pixi/i.test(pathname)) pixiRequests.push(pathname);
    });
    await page.route('**/api/project/getProjectData/blueprint-graph', route => route.fulfill({json: {
        code: 200, msg: '',
        data: {id: 'blueprint-graph', name: '蓝图运行图', dataJson: JSON.stringify(blueprintRuntimeProject)},
    }}));
    await page.route('**/api/release/getReleaseInfo/blueprint-graph-release', route => route.fulfill({json: {
        code: 200, msg: '', data: {encrypt: false},
    }}));
    await page.route('**/api/release/getReleaseData', route => route.fulfill({json: {
        code: 200, msg: '',
        data: {
            name: '蓝图运行图发布版',
            dataJson: JSON.stringify({projectJson: JSON.stringify(blueprintRuntimeProject), fonts: [], dynamicScripts: [], components: []}),
        },
    }}));

    const target = page.locator('#graph-target [data-layer-transform="graph-target"]');
    const timerRuns = () => page.evaluate(() => (window as any).__bpGraphTimerRuns as number | undefined);
    const expectTimerStoppedAfterLeaving = async () => {
        await navigate(page, '/designer?id=empty-after-blueprint-runtime');
        await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
        await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.mode)).toBe('0');
        const stoppedAt = await timerRuns();
        if (typeof stoppedAt !== 'number') throw new Error('Blueprint timer did not run before the runtime view closed.');
        expect(stoppedAt).toBeGreaterThan(0);
        await page.waitForTimeout(350);
        expect(await timerRuns()).toBe(stoppedAt);
    };

    await page.goto('/designer?id=blueprint-graph');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await expect(target).toHaveCSS('visibility', 'visible');
    await page.waitForTimeout(350);
    expect(await timerRuns()).toBeUndefined();

    await navigate(page, '/preview?id=blueprint-graph');
    await expect(page.locator('.datavisool-project-view')).toBeVisible({timeout: projectViewTimeout});
    await expect(target).toHaveCSS('visibility', 'hidden', {timeout: projectViewTimeout});
    await expect.poll(async () => (await timerRuns()) ?? 0).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.mode)).toBe('1');
    await expectTimerStoppedAfterLeaving();

    const beforeRelease = await timerRuns();
    await navigate(page, `/release/${Buffer.from('blueprint-graph-release').toString('base64')}`);
    await expect(page.locator('.datavisool-project-release')).toBeVisible({timeout: projectViewTimeout});
    await expect(target).toHaveCSS('visibility', 'hidden', {timeout: projectViewTimeout});
    await expect.poll(async () => (await timerRuns()) ?? 0).toBeGreaterThan(beforeRelease ?? 0);
    await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.mode)).toBe('2');
    const stoppedAt = await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        await (await startApplication()).stopPlugin('blueprint-node-timer');
        return (window as any).__bpGraphTimerRuns as number;
    });
    await page.waitForTimeout(350);
    expect(await timerRuns()).toBe(stoppedAt);
    await expect(target).toHaveCSS('visibility', 'hidden');
    await expectTimerStoppedAfterLeaving();

    expect(editorBlueprintUiRequests).toEqual([]);
    expect(popupUiRequests).toEqual([]);
    expect(pixiRequests).toEqual([]);
});

for (const loop of [true, false]) {
    test(`发布蓝图定时器${loop ? '连续执行并在退出后清理' : '首次触发后只额外执行一次'}`, async ({page}) => {
        await page.clock.install();
        const [graph] = blueprintRuntimeProject.bluePrintManager;
        const data = {...blueprintRuntimeProject, bluePrintManager: [{...graph, bpNodeConfigMap: {
            ...graph.bpNodeConfigMap,
            'graph-timer': {...graph.bpNodeConfigMap['graph-timer'], loop, interval: 60},
        }}]};
        await mockPublishedProject(page, 'timer-lifecycle', data);
        await page.goto(`/release/${Buffer.from('timer-lifecycle').toString('base64')}`);
        const count = () => page.evaluate(() => Reflect.get(window, '__bpGraphTimerRuns') as number);
        await expect.poll(count).toBe(1);
        for (let minutes = 1; minutes <= 12; minutes++) {
            await page.clock.fastForward(60_000);
            await expect.poll(count).toBe(loop ? minutes + 1 : 2);
        }

        await navigate(page, '/designer?id=empty-after-timer');
        await expect(page.locator('#designer-ds-content')).toBeVisible();
        const stoppedAt = await count();
        await page.clock.fastForward(180_000);
        expect(await count()).toBe(stoppedAt);
    });
}

async function mockPublishedProject(page: Page, id: string, project: unknown) {
    await page.route(`**/api/release/getReleaseInfo/${id}`, route => route.fulfill({json: {code: 200, msg: '', data: {encrypt: false}}}));
    await page.route('**/api/release/getReleaseData', route => route.fulfill({json: {
        code: 200, msg: '', data: {name: id, dataJson: JSON.stringify({projectJson: JSON.stringify(project)})},
    }}));
}

async function openLiveDataRelease(page: Page, data: DataConfigType) {
    const id = 'live-reading';
    const project = {
        ...publishedProject,
        layerManager: {
            layerHeader: id, layerTail: id,
            layerConfigs: {[id]: {id, type: 'BaseText', name: '实时读数', x: 30, y: 30, width: 240, height: 60, order: 1}},
            elemConfigs: {[id]: {base: {id, type: 'BaseText', name: '实时读数'}, data}},
        },
    };
    await mockPublishedProject(page, id, project);
    await page.goto(`/release/${Buffer.from(id).toString('base64')}`);
    return page.locator(`#${id}`);
}

test('发布页的 WebSocket 断线后重连，切走项目时取消待执行的重连', async ({page, baseURL}) => {
    await page.clock.install();
    const url = new URL('/__fixture/readings', baseURL);
    url.protocol = 'ws:';
    const connections: WebSocketRoute[] = [];
    await page.routeWebSocket(url.href, socket => {
        connections.push(socket);
        socket.send(`实时值 ${connections.length}`);
    });
    const reading = await openLiveDataRelease(page, {sourceType: 'webSocket', webSocket: {url: url.href}});
    await expect(reading.getByText('实时值 1', {exact: true})).toBeVisible();

    await connections[0].close({code: 1012, reason: 'test restart'});
    await expect(reading.getByText('数据加载失败...')).toBeVisible();
    await page.clock.fastForward(3_200);
    await expect(reading.getByText('实时值 2', {exact: true})).toBeVisible();
    await expect(reading.getByText('数据加载失败...')).toHaveCount(0);

    await connections[1].close({code: 1012, reason: 'test restart'});
    await expect(reading.getByText('数据加载失败...')).toBeVisible();
    await navigate(page, '/designer?id=empty-after-websocket');
    await expect(reading).toHaveCount(0);
    await expect(page.locator('#designer-ds-content')).toBeVisible();
    await page.clock.fastForward(12_000);
    expect(connections).toHaveLength(2);
});

test('发布页的 MQTT 断线后重新订阅，离开发布页时断开连接', async ({page, baseURL}) => {
    const target = new URL('/mqtt', baseURL);
    target.protocol = 'ws:';
    const subscriptions: Array<{socket: WebSocketRoute; topic: string}> = [];
    const closedByClient: WebSocketRoute[] = [];
    await page.routeWebSocket(target.href, socket => {
        socket.onClose(() => { closedByClient.push(socket); });
        socket.onMessage(message => {
            const bytes = Buffer.from(message);
            const type = bytes[0] >> 4;
            if (type === 1) socket.send(Buffer.from([0x20, 2, 0, 0])); // CONNACK for MQTT 3.1.1.
            if (type !== 8) return;
            const topic = bytes.subarray(6, 6 + bytes.readUInt16BE(4));
            subscriptions.push({socket, topic: topic.toString()});
            socket.send(Buffer.from([0x90, 3, bytes[2], bytes[3], 0])); // SUBACK, preserving packet ID.
            const payload = Buffer.from(`MQTT reading ${subscriptions.length}`);
            socket.send(Buffer.concat([Buffer.from([0x30, 2 + topic.length + payload.length, 0, topic.length]), topic, payload]));
        });
    });
    const reading = await openLiveDataRelease(page, {sourceType: 'mqtt', mqtt: {
        host: `ws://${target.hostname}`, port: Number(target.port), topics: 'live/readings',
        filter: 'value => value.message', protocolVersion: 4, reconnectPeriod: 250,
    }});
    await expect(reading.getByText('MQTT reading 1', {exact: true})).toBeVisible();
    await subscriptions[0].socket.close({code: 1012, reason: 'test broker restart'});
    await expect(reading.getByText('MQTT reading 2', {exact: true})).toBeVisible({timeout: 10_000});
    expect(subscriptions.map(({topic}) => topic)).toEqual(['live/readings', 'live/readings']);

    await navigate(page, '/designer?id=empty-after-mqtt');
    await expect(reading).toHaveCount(0);
    await expect.poll(() => closedByClient.includes(subscriptions[1].socket)).toBe(true);
});

test('发布页的定时 API 请求失败后恢复，切走项目后不再发请求', async ({page}) => {
    await page.clock.install();
    let attempts = 0;
    await page.route('**/__fixture/polling-readings', route => {
        attempts++;
        return attempts === 1
            ? route.fulfill({status: 503, json: {message: 'test provider restart'}})
            : route.fulfill({json: `数据恢复 ${attempts}`});
    });
    const reading = await openLiveDataRelease(page, {sourceType: 'api', apiData: {
        url: '/__fixture/polling-readings', method: 'get', autoFlush: true, frequency: 5,
    }});
    await expect(reading.getByText('数据加载失败...')).toBeVisible();
    await page.clock.fastForward(5_100);
    await expect(reading.getByText('数据恢复 2', {exact: true})).toBeVisible();
    await expect(reading.getByText('数据加载失败...')).toHaveCount(0);
    await navigate(page, '/designer?id=empty-after-polling');
    await expect(reading).toHaveCount(0);
    const stoppedAt = attempts;
    await page.clock.fastForward(20_000);
    expect(attempts).toBe(stoppedAt);
});

test('蓝图 WebSocket 节点发送数据并处理应答、断线、重新初始化和清理', async ({page, baseURL}) => {
    const url = new URL('/__fixture/blueprint-ws', baseURL);
    url.protocol = 'ws:';
    const connections: WebSocketRoute[] = [];
    const outgoing: unknown[] = [];
    const clientClosed: WebSocketRoute[] = [];
    await page.routeWebSocket(url.href, socket => {
        connections.push(socket);
        const connection = connections.length;
        socket.onClose(() => { clientClosed.push(socket); });
        socket.onMessage(payload => {
            outgoing.push(JSON.parse(payload.toString()));
            socket.send(JSON.stringify({ack: connection}));
        });
    });

    const id = 'blueprint-websocket';
    await mockPublishedProject(page, id, communicationBlueprint('ws', 'BPWebSocketNode', {url: url.href, filter: 'item => JSON.parse(item)'}, [
        ['open-connection:click:1', 'ws:init:0'],
        ['send-reading:click:1', 'make-payload:execute:0'], ['make-payload:afterExecute:1', 'ws:send:0'],
        ['ws:onOpen:1', 'track-open:execute:0'], ['ws:onMessage:1', 'track-message:execute:0'], ['ws:onClose:1', 'track-close:execute:0'],
    ]));
    await page.goto(`/release/${Buffer.from(id).toString('base64')}`);
    const events = () => page.evaluate(() => Reflect.get(window, 'blueprintTransportEvents') ?? []);
    const connect = page.getByRole('button', {name: '建立测试连接'});
    const send = page.getByRole('button', {name: '发送测试数据'});
    await connect.click();
    await expect.poll(events).toEqual([['open', connectionButton]]);
    await send.click();
    await expect.poll(events).toEqual([['open', connectionButton], ['message', {ack: 1}]]);
    expect(outgoing).toEqual([{reading: 42}]);
    await connections[0].close({code: 1012, reason: 'test disruption'});
    await expect.poll(events).toEqual([['open', connectionButton], ['message', {ack: 1}], ['close', connectionButton]]);
    await connect.click();
    await expect.poll(() => connections.length).toBe(2);
    await expect.poll(events).toHaveLength(4);
    await send.click();
    await expect.poll(events).toEqual([
        ['open', connectionButton], ['message', {ack: 1}], ['close', connectionButton], ['open', connectionButton], ['message', {ack: 2}],
    ]);
    expect(outgoing).toEqual([{reading: 42}, {reading: 42}]);
    await navigate(page, '/designer?id=empty-after-blueprint-websocket');
    await expect(page.locator('#designer-ds-content')).toBeVisible();
    await expect.poll(() => clientClosed.includes(connections[1])).toBe(true);
});

test('蓝图 MQTT 节点验证订阅、发布和重连后的消息交付', async ({page, baseURL}) => {
    const target = new URL('/mqtt', baseURL);
    target.protocol = 'ws:';
    const topic = Buffer.from('blueprint/readings');
    const subscriptions: WebSocketRoute[] = [];
    const outgoing: unknown[] = [];
    const clientClosed: WebSocketRoute[] = [];
    await page.routeWebSocket(target.href, socket => {
        const brokerMessage = (value: string) => {
            const payload = Buffer.from(value);
            socket.send(Buffer.concat([Buffer.from([0x30, 2 + topic.length + payload.length, 0, topic.length]), topic, payload]));
        };
        socket.onClose(() => { clientClosed.push(socket); });
        socket.onMessage(message => {
            const bytes = Buffer.from(message);
            switch (bytes[0] >> 4) {
                case 1:
                    socket.send(Buffer.from([0x20, 2, 0, 0]));
                    break;
                case 8:
                    expect(bytes.subarray(6, 6 + bytes.readUInt16BE(4))).toEqual(topic);
                    subscriptions.push(socket);
                    socket.send(Buffer.from([0x90, 3, bytes[2], bytes[3], 0]));
                    brokerMessage(`已连接 ${subscriptions.length}`);
                    break;
                case 3: {
                    const topicEnd = 4 + bytes.readUInt16BE(2);
                    expect(bytes.subarray(4, topicEnd)).toEqual(topic);
                    outgoing.push(JSON.parse(bytes.subarray(topicEnd).toString()));
                    brokerMessage(`已收到 ${outgoing.length}`);
                    break;
                }
            }
        });
    });
    const id = 'blueprint-mqtt';
    await mockPublishedProject(page, id, communicationBlueprint('mq', 'BPMqttNode', {
        host: `ws://${target.hostname}`, port: Number(target.port), topics: topic.toString(), protocolVersion: 4,
        reconnectPeriod: 250, filter: 'value => value.message',
    }, [
        ['open-connection:click:1', 'mq:subscribe:0'],
        ['send-reading:click:1', 'make-payload:execute:0'], ['make-payload:afterExecute:1', 'mq:publish:0'],
        ['mq:connect:1', 'track-open:execute:0'], ['mq:message:1', 'track-message:execute:0'], ['mq:close:1', 'track-close:execute:0'],
    ]));
    await page.goto(`/release/${Buffer.from(id).toString('base64')}`);
    const events = () => page.evaluate(() => Reflect.get(window, 'blueprintTransportEvents') ?? []);
    await page.getByRole('button', {name: '建立测试连接'}).click();
    await expect.poll(events).toEqual([['open', connectionButton], ['message', '已连接 1']]);
    const send = page.getByRole('button', {name: '发送测试数据'});
    await send.click();
    await expect.poll(events).toEqual([['open', connectionButton], ['message', '已连接 1'], ['message', '已收到 1']]);
    expect(outgoing).toEqual([{reading: 42}]);
    await subscriptions[0].close({code: 1012, reason: 'test broker restart'});
    await expect.poll(events, {timeout: 10_000}).toEqual([
        ['open', connectionButton], ['message', '已连接 1'], ['message', '已收到 1'], ['close', connectionButton],
        ['open', connectionButton], ['message', '已连接 2'],
    ]);
    await send.click();
    await expect.poll(events).toHaveLength(7);
    expect((await events()).at(-1)).toEqual(['message', '已收到 2']);
    expect(outgoing).toEqual([{reading: 42}, {reading: 42}]);
    await navigate(page, '/designer?id=empty-after-blueprint-mqtt');
    await expect(page.locator('#designer-ds-content')).toBeVisible();
    await expect.poll(() => clientClosed.includes(subscriptions[1])).toBe(true);
});

test('运行弹框由原管理器销毁，延迟导入完成时不会为旧任务重新打开', async ({page}) => {
    const projectPath = '**/api/project/getProjectData/blueprint-popup-runtime';
    await page.route(projectPath, route => route.fulfill({json: {
        code: 200, msg: '',
        data: {id: 'blueprint-popup-runtime', name: '弹框资源清理', dataJson: JSON.stringify(blueprintPopupRuntimeProject)},
    }}));

    const popup = page.locator('.popup-box-dialog');
    let releasePopupImport!: () => void;
    let reportPopupImportStarted!: () => void;
    const popupImportGate = new Promise<void>(resolve => { releasePopupImport = resolve; });
    const popupImportStarted = new Promise<void>(resolve => { reportPopupImportStarted = resolve; });
    await page.route('**/src/plugins/blueprint-node-popup-box/showModal.ts*', async route => {
        reportPopupImportStarted();
        await popupImportGate;
        await route.continue();
    });
    try {
        await page.goto('/preview?id=blueprint-popup-runtime');
        await expect(page.locator('.datavisool-project-view')).toBeVisible({timeout: projectViewTimeout});
        await popupImportStarted;
        await navigate(page, '/designer?id=empty-after-stale-popup');
        await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
        releasePopupImport();
        await page.waitForTimeout(250);
        await expect(popup).toHaveCount(0);

        await navigate(page, '/preview?id=blueprint-popup-runtime');
        await expect(page.locator('.datavisool-project-view')).toBeVisible({timeout: projectViewTimeout});
        await expect(popup).toBeVisible({timeout: projectViewTimeout});
        await navigate(page, '/designer?id=empty-after-popup-runtime');
        await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
        await expect(popup).toHaveCount(0);
    } finally {
        releasePopupImport();
    }
});

test('编辑器预览等待保存结果，失败时关闭预览窗口', async ({page}) => {
    const id = 'preview-fixture';
    let finishSave!: () => void;
    const saveGate = new Promise<void>(resolve => { finishSave = resolve; });
    await page.route('**/api/project/update', async route => {
        await saveGate;
        await route.fulfill({json: {code: 200, msg: '', data: false}});
    });

    await page.goto(`/designer?id=${id}`);
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const opened = page.waitForEvent('popup');
    const saving = page.waitForRequest('**/api/project/update');
    try {
        await page.getByRole('button', {name: '预览项目'}).click();
        const preview = await opened;
        expect(preview.url()).toBe('about:blank');
        expect((await saving).postDataJSON()).toMatchObject({id});
        finishSave();
        await expect.poll(() => preview.isClosed()).toBe(true);
        await expect(page.getByRole('button', {name: '保存失败 · 点击重试'})).toBeVisible();
    } finally {
        finishSave();
    }
});

test('编辑器加载失败后可重试并切换项目', async ({page}) => {
    const path = '**/api/project/getProjectData/retry';
    await page.route(path, route => route.fulfill({
        json: {code: 200, msg: '', data: null},
    }));
    await page.goto('/designer?id=retry');
    await expect(page.getByRole('heading', {name: '项目加载失败'})).toBeVisible({timeout: projectViewTimeout});
    await page.unroute(path);
    await page.getByRole('button', {name: '重试'}).click();
    await expect(page.locator('#designer-ds-content')).toBeVisible();
    await expect(page).toHaveTitle('项目 retry');
    await navigate(page, '/designer?id=second');
    await expect(page).toHaveTitle('项目 second');
    await expect(page.locator('#designer-ds-content')).toBeVisible();
});

test('切换项目时取消上一会话尚未返回的请求', async ({page}) => {
    await page.goto('/designer?id=first');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});

    const path = '**/api/project/getProjectData/stale';
    let releaseResponse!: () => void;
    const responseGate = new Promise<void>(resolve => { releaseResponse = resolve; });
    await page.route(path, async route => {
        await responseGate;
        await route.fulfill({json: {
            code: 200, msg: '',
            data: {id: 'stale', name: '过期项目', dataJson: JSON.stringify(editingProject)},
        }}).catch(() => {});
    });

    try {
        const requestStarted = page.waitForRequest(path);
        await navigate(page, '/designer?id=stale');
        const request = await requestStarted;
        const requestCancelled = page.waitForEvent('requestfailed', candidate => candidate === request);
        await navigate(page, '/designer?id=current');
        expect((await requestCancelled).failure()?.errorText).toContain('ERR_ABORTED');
        await expect(page).toHaveTitle('项目 current');
        await expect(page.locator('#designer-ds-content')).toBeVisible();
    } finally {
        releaseResponse();
    }
});

test('工具栏和快捷键共用撤销历史，切换项目后清空旧记录', async ({page}) => {
    await page.goto('/designer?id=first-history');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    const text = canvas.locator('.base-text-component');
    const toolbar = page.getByRole('toolbar', {name: '画布工具'});
    const addText = toolbar.getByRole('button', {name: '添加基础文本'});
    const undo = toolbar.getByRole('button', {name: '撤销', exact: true});
    const redo = toolbar.getByRole('button', {name: '重做', exact: true});

    await addText.click();
    await expect(text).toHaveCount(1);
    await page.keyboard.press('Meta+z');
    await expect(text).toHaveCount(0);
    await redo.click();
    await expect(text).toHaveCount(1);
    await undo.click();
    await expect(text).toHaveCount(0);

    await navigate(page, '/designer?id=second-history');
    await expect(page).toHaveTitle('项目 second-history');
    await expect(canvas).toBeVisible();
    await redo.click();
    await expect(text).toHaveCount(0);
    await addText.click();
    await expect(text).toHaveCount(1);
    await undo.click();
    await expect(text).toHaveCount(0);
    await page.keyboard.press('Meta+Shift+z');
    await expect(text).toHaveCount(1);
});

test('蓝图与画布改动按提交顺序撤销和重做', async ({page}) => {
    await page.goto('/designer?id=history-order');
    const canvas = page.locator('#designer-ds-content');
    await expect(canvas).toBeVisible({timeout: projectViewTimeout});
    const toolbar = page.getByRole('toolbar', {name: '画布工具'});
    const blueprint = toolbar.getByRole('button', {name: '打开蓝图编辑器'});
    const text = canvas.locator('.base-text-component');
    await toolbar.getByRole('button', {name: '添加基础文本'}).click();
    await expect(text).toHaveCount(1);
    await blueprint.click();
    const tabs = page.getByRole('tablist', {name: '蓝图页面'}).getByRole('tab');
    await expect(tabs.first()).toBeVisible();
    const count = await tabs.count();
    await page.getByRole('button', {name: '新增页面'}).click();
    await expect(tabs).toHaveCount(count + 1);

    await page.keyboard.press('Meta+z');
    await expect(tabs).toHaveCount(count);
    await expect(text).toHaveCount(1);
    await page.keyboard.press('Meta+Shift+z');
    await expect(tabs).toHaveCount(count + 1);
    await expect(text).toHaveCount(1);
});

test('项目保存失败后保留编辑界面，重试沿用原存储格式', async ({page}) => {
    const submitted: Array<{id: string; dataJson: string}> = [];
    await page.route('**/api/project/update', route => {
        submitted.push(route.request().postDataJSON());
        return route.fulfill({json: {code: 200, msg: '', data: submitted.length > 1}});
    });
    await page.goto('/designer?id=save-fixture');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    const retry = page.getByRole('button', {name: '保存失败 · 点击重试'});
    await expect(retry).toBeVisible();
    await expect(page.locator('#designer-ds-content')).toBeVisible();
    await retry.click();
    await expect(page.getByRole('button', {name: /^已保存 /})).toBeVisible();
    expect(submitted).toHaveLength(2);
    const decoded = submitted.map(({id, dataJson}) => {
        expect(id).toBe('save-fixture');
        expect(ProjectDataCodecUtil.isCompressed(dataJson)).toBe(true);
        return JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(dataJson));
    });
    expect(decoded[1]).toEqual(decoded[0]);
    expect(decoded[1]).toMatchObject({canvasManager: {width: 840, height: 480}});
});

test('导入落地后拦截此前用旧画布排队的保存', async ({page}) => {
    let saveRequests = 0;
    await page.route('**/api/project/update', route => {
        saveRequests++;
        return route.fulfill({json: {code: 200, msg: '', data: true}});
    });
    let releaseImport!: () => void;
    const importResult = new Promise<void>(resolve => { releaseImport = resolve; });
    await page.route('**/api/import/importProject', async route => {
        await importResult;
        await route.fulfill({json: {code: 200, msg: '项目已导入，请重新加载', data: true}});
    });
    await page.goto('/designer?id=queued-project-save');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const more = page.getByRole('button', {name: '更多项目操作'});
    try {
        const chooser = page.waitForEvent('filechooser');
        await more.click();
        await page.getByRole('menuitem', {name: '导入项目'}).click();
        await (await chooser).setFiles({name: 'fixture.zip', mimeType: 'application/zip', buffer: Buffer.from('fixture')});
        const uploading = page.waitForRequest('**/api/import/importProject');
        await page.getByRole('button', {name: '开始导入'}).click();
        expect((await uploading).postData()).toContain('queued-project-save');
        await expect(page.getByRole('dialog', {name: '导入项目'})).toHaveCount(0);
        await more.click();
        await page.getByRole('menuitem', {name: '保存项目'}).click();
        await expect(page.locator('.workspace-save-status')).toHaveText('保存中');
    } finally {
        releaseImport();
    }
    await expect(page.getByRole('dialog', {name: '项目导入完成'})).toBeVisible();
    await expect(page.locator('.workspace-save-status')).toHaveText('保存失败 · 点击重试');
    expect(saveRequests).toBe(0);
});

test('编辑器按注册顺序呈现各面板，并装配蓝图和快捷键入口', async ({page}) => {
    await page.goto('/designer?id=panels');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const dock = page.locator('.designer-left-menus');
    const panels = [
        ['组件库', '组件库'],
        ['资源库', '资源库'],
        ['图层', '图层列表'],
        ['模板库', '模板库'],
        ['全局变量', '全局变量'],
        ['子项目', '子项目'],
    ];
    await expect(dock.getByRole('button')).toHaveText([...panels.map(([label]) => label), 'Agent 工作台']);
    const content = page.locator('.designer-left-panel');
    for (const [label, heading] of panels) {
        await dock.getByRole('button', {name: label, exact: true}).click();
        await expect(content.getByRole('heading', {name: heading, exact: true})).toBeVisible();
    }
    const assistant = dock.getByRole('button', {name: 'Agent 工作台', exact: true});
    const prompt = page.locator('.agent-workbench').getByPlaceholder(/描述需求/);
    await assistant.click();
    await expect(assistant).toHaveAttribute('aria-expanded', 'true');
    await expect(content).toHaveCount(0);
    await prompt.fill('切换面板后保留输入');
    await page.getByRole('button', {name:'退出工作台'}).click();
    await page.getByRole('button', {name: '打开组件库', exact: true}).click();
    await expect(content.getByRole('heading', {name: '组件库', exact: true})).toBeVisible();
    await expect(prompt).toBeHidden();
    await expect(assistant).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('ControlOrMeta+Alt+KeyA');
    await expect(content).toHaveCount(0);
    await expect(prompt).toHaveValue('切换面板后保留输入');
    await page.keyboard.press('Escape');
    await expect(prompt).toBeHidden();
    await expect(assistant).toBeFocused();
    await page.getByRole('button', {name: '快捷键帮助', exact: true}).click();
    await expect(page.locator('.hotkey-modal')).toBeVisible();
    await page.locator('.hotkey-modal').getByRole('button', {name: '关闭', exact: true}).click();
    await expect(page.locator('.hotkey-modal')).toBeHidden();
    await page.getByRole('button', {name: '打开蓝图编辑器', exact: true}).click();
    await expect(page.locator('.bp-header-title')).toHaveText('蓝图编辑器');
});

test('左侧栏按插件声明的分组和顺序排列，撤回最后一个入口时移除分组', async ({page}) => {
    await page.goto('/designer?id=dock-groups');
    const dock = page.locator('.designer-left-menus');
    const groups = dock.locator('.designer-left-menu-group');
    await expect(groups).toHaveCount(1, {timeout: projectViewTimeout});

    const unregister = await page.evaluateHandle(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const editorLayout = (await startApplication()).get('editorLayout');
        const panel = {group: 'tools', icon: null, Panel: () => '工具面板'};
        const removeAfter = editorLayout.registerDockPanel({...panel, id: 'after', label: '后置工具', order: 80});
        const removeBefore = editorLayout.registerDockPanel({...panel, id: 'before', label: '前置工具', order: 5});
        return () => { removeBefore(); removeAfter(); };
    });
    await expect(groups).toHaveCount(2);
    await expect(groups.first().getByRole('button')).toHaveText(['前置工具', '后置工具']);
    const assistant = groups.last().getByRole('button', {name: 'Agent 工作台', exact: true});
    await assistant.click();
    await expect(page.locator('.agent-workbench')).toBeVisible();
    await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        await (await startApplication()).stopPlugin('editor-ai');
    });
    await expect(page.locator('.agent-workbench')).toHaveCount(0);
    await expect(assistant).toHaveCount(0);
    await expect(groups.first().getByRole('button')).toHaveText(['前置工具', '后置工具']);
    await groups.first().getByRole('button', {name: '后置工具'}).click();
    await expect(page.locator('.designer-left-panel')).toHaveText('工具面板');
    await unregister.evaluate(remove => remove());
    await expect(groups).toHaveCount(1);
    await expect(page.locator('.designer-left-panel')).toHaveCount(0);
    await unregister.dispose();
});

test('停用模板库插件撤下当前面板和按钮', async ({page}) => {
    await page.goto('/designer?id=unregister');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const dock = page.locator('.designer-left-menus');
    const templates = dock.getByRole('button', {name: '模板库', exact: true});
    await templates.click();
    await expect(page.locator('.designer-left-panel').getByRole('heading', {name: '模板库'})).toBeVisible();
    await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        await (await startApplication()).stopPlugin('editor-template-library');
    });
    await expect(templates).toHaveCount(0);
    await expect(page.locator('.designer-left-panel')).toHaveCount(0);
    await dock.getByRole('button', {name: '组件库', exact: true}).click();
    await expect(page.locator('.designer-left-panel').getByRole('heading', {name: '组件库'})).toBeVisible();
});

test('画布事件和吸附按编辑场景隔离，预览和发布允许组件接收指针事件', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    const target = blueprintRuntimeProject.layerManager.layerConfigs['graph-target'];
    const project = {
        ...editingProject,
        layerManager: {
            layerHeader: target.id, layerTail: 'alignment-target',
            layerConfigs: {
                [target.id]: {...target, x: 100, y: 200, width: 64, height: 40, next: 'alignment-target'},
                'alignment-target': {...target, id: 'alignment-target', x: 250, y: 200, width: 64, height: 40, prev: target.id},
            },
        },
    };
    await page.route('**/api/project/getProjectData/controls-*', route => {
        const id = new URL(route.request().url()).pathname.split('/').at(-1);
        return route.fulfill({json: {code: 200, msg: '', data: {id, name: id, dataJson: JSON.stringify(project)}}});
    });
    await page.route('**/api/project/getSubProjectList/controls-root', route =>
        route.fulfill({json: {code: 200, msg: '', data: [{id: 'controls-child', name: '控件子项目'}]}}));
    await page.route('**/api/project/update', route => route.fulfill({json: {code: 200, msg: '', data: true}}));
    await page.route('**/api/release/getReleaseData', route => route.fulfill({json: {code: 200, msg: '', data: {
        name: '控件发布项目',
        dataJson: JSON.stringify({projectJson: JSON.stringify(project), fonts: [], dynamicScripts: [], components: []}),
    }}}));

    await page.goto('/designer?id=controls-root');
    const footer = page.getByRole('group', {name: '编辑辅助操作'});
    const event = footer.getByRole('button', {name: '允许触发组件原生事件'});
    const snap = footer.getByRole('button', {name: '开启排版吸附'});
    const component = page.locator(`[data-layer-transform="${target.id}"]`);
    await expect(component).toHaveCSS('pointer-events', 'none', {timeout: projectViewTimeout});
    await expect(event).toHaveAttribute('aria-pressed', 'false');
    await expect(snap).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', {name: '重置视图'}).click();

    const move = async (distance: number) => {
        const {x, y, width, height} = (await component.boundingBox())!;
        await page.mouse.move(x + width / 2, y + height / 2);
        await page.mouse.down();
        await page.mouse.move(x + width / 2 + distance, y + height / 2, {steps: 12});
        await page.mouse.up();
    };
    const targetLayer = page.locator(`#${target.id}`);
    await move(83);
    await expect(targetLayer).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 186, 200)');
    await page.keyboard.press('Meta+z');
    await expect(targetLayer).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 100, 200)');
    await snap.click();
    await move(83);
    await expect(targetLayer).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 183, 200)');

    await event.click();
    await expect(component).toHaveCSS('pointer-events', 'auto');
    await component.evaluate(element => element.addEventListener('click', () => element.setAttribute('data-clicked', 'true')));
    await component.click();
    await expect(component).toHaveAttribute('data-clicked', 'true');
    await page.getByRole('button', {name: '子项目', exact: true}).click();
    await page.locator('.sub-project-item').filter({hasText: '控件子项目'}).click();
    await expect(event).toHaveAttribute('aria-pressed', 'false');
    await expect(snap).toHaveAttribute('aria-pressed', 'true');
    await expect(component).toHaveCSS('pointer-events', 'none');
    await page.locator('.sub-project-item.main-project').click();
    await expect(event).toHaveAttribute('aria-pressed', 'true');
    await expect(snap).toHaveAttribute('aria-pressed', 'false');
    await expect(component).toHaveCSS('pointer-events', 'auto');

    await page.reload();
    await expect(footer).toBeVisible({timeout: projectViewTimeout});
    await expect(event).toHaveAttribute('aria-pressed', 'false');
    await expect(snap).toHaveAttribute('aria-pressed', 'true');
    await expect(component).toHaveCSS('pointer-events', 'none');
    await navigate(page, '/preview?id=controls-root');
    await expect(page.locator('.datavisool-project-view').locator(component)).toHaveCSS('pointer-events', 'auto');
    await navigate(page, `/release/${Buffer.from('published').toString('base64')}`);
    await expect(page.locator('.datavisool-project-release').locator(component)).toHaveCSS('pointer-events', 'auto');
});

test('场景能力在切换和关闭后失效，返回主项目保留独立数据', async ({page}) => {
    await page.goto('/login');
    const result = await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const application = await startApplication();
        const createSession = await application.get('editProjectLoader').prepare();
        const session = createSession();
        try {
            await session.load('scene-root');
            const workspace = session.editing!;
            const root = workspace.readScene()!;
            const repairRequiresBoundCanvas = await application.get('editorCanvas').prepareRepair()
                .then(() => false, error => error?.name === 'AbortError');
            root.updateCanvasConfig({...root.readCanvasConfig(), width: 731});
            root.updateFilterConfig({enable: true, blur: 3});
            root.themes.replace([{id: 'root-theme', name: '根主题', colors: {main: '#123456'}}]);
            root.variables.save({key: 'shared-name', value: {count: 1}, triggerSource: {sourceType: 'static'}});
            const variable = root.variables.list()[0];
            const detached = root.variables.read(variable.id)!;
            (detached.value as {count: number}).count = 99;
            const themes = root.themes.read();
            themes[0].colors.main = '#ffffff';
            const detachedReads = {
                value: root.variables.read(variable.id)!.value,
                color: root.themes.read()[0].colors.main,
            };

            await workspace.open('scene-child');
            const child = workspace.readScene()!;
            const staleWrites = {
                active: root.isActive(),
                canvas: root.updateCanvasConfig({width: 999}),
                filter: root.updateFilterConfig({blur: 99}),
                theme: root.themes.replace([]),
                variable: root.variables.save({key: 'stale', value: 99}),
                copy: root.variables.copy(variable.id),
                remove: root.variables.remove(variable.id),
            };
            const childBefore = {width: child.readCanvasConfig()!.width, variables: child.variables.list()};
            child.updateCanvasConfig({...child.readCanvasConfig(), width: 532});
            child.variables.save({key: 'shared-name', value: 2, triggerSource: {sourceType: 'static'}});
            const childSnapshot = session.getSnapshot();
            await workspace.open('scene-root');
            const returned = workspace.readScene()!;
            const rootData = {
                width: returned.readCanvasConfig()!.width,
                filter: returned.readFilterConfig(),
                themes: returned.themes.read(),
                variables: returned.variables.list().map(item => returned.variables.read(item.id)),
                oldHandleStillExpired: !root.isActive(),
                childHandleExpired: !child.isActive(),
                newVersion: returned.version > root.version,
            };
            session.close();
            return {
                detachedReads, staleWrites, childBefore, rootData, repairRequiresBoundCanvas,
                childSnapshot: {id: childSnapshot?.id, width: childSnapshot?.data.canvasManager?.width},
                afterClose: {
                    active: returned.isActive(),
                    scene: workspace.readScene(),
                    save: returned.variables.save({key: 'after-close'}),
                    canvas: returned.updateCanvasConfig({width: 777}),
                },
            };
        } finally {
            session.close();
        }
    });
    expect(result.detachedReads).toEqual({value: {count: 1}, color: '#123456'});
    expect(result.repairRequiresBoundCanvas).toBe(true);
    expect(result.staleWrites).toEqual({
        active: false, canvas: false, filter: false, theme: false,
        variable: 'inactive-scene', copy: 'inactive-scene', remove: false,
    });
    expect(result.childBefore).toEqual({width: 840, variables: []});
    expect(result.childSnapshot).toEqual({id: 'scene-child', width: 532});
    expect(result.rootData).toMatchObject({
        width: 731, filter: {enable: true, blur: 3},
        themes: [{id: 'root-theme', colors: {main: '#123456'}}],
        variables: [{key: 'shared-name', value: {count: 1}}],
        oldHandleStillExpired: true, childHandleExpired: true, newVersion: true,
    });
    expect(result.afterClose).toEqual({active: false, scene: undefined, save: 'inactive-scene', canvas: false});
});

test('画布修复能力绑定实际画布，切换项目和关闭后拒绝旧句柄', async ({page}) => {
    await page.goto('/designer?id=repair-root');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const initiallyAvailable = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const application = await startApplication();
        const scene = application.get('designerSession').readEditingScene()!;
        const repair = await application.get('editorCanvasRepair').prepare();
        (window as any).__runtimeRepairProbe = {scene, repair};
        return Boolean(repair.readRepairAnalysis(scene.version));
    });
    expect(initiallyAvailable).toBe(true);

    await navigate(page, '/designer?id=repair-child');
    await expect(page).toHaveTitle('项目 repair-child');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const afterSwitch = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const application = await startApplication();
        const {scene: previous, repair} = (window as any).__runtimeRepairProbe;
        const current = application.get('designerSession').readEditingScene()!;
        const nextRepair = await application.get('editorCanvasRepair').prepare();
        return {
            changedIdentity: current.identity !== previous.identity,
            oldRead: repair.readRepairAnalysis(previous.version),
            oldWrite: repair.repairTailPointer(previous.version),
            currentAvailable: Boolean(nextRepair.readRepairAnalysis(current.version)),
        };
    });
    expect(afterSwitch).toEqual({changedIdentity: true, oldRead: undefined, oldWrite: false, currentAvailable: true});

    await navigate(page, '/login');
    await expect(page.locator('.datavisool-designer-main-editor')).toHaveCount(0);
    const afterClose = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const application = await startApplication();
        const {scene, repair} = (window as any).__runtimeRepairProbe;
        delete (window as any).__runtimeRepairProbe;
        return {
            oldRead: repair.readRepairAnalysis(scene.version),
            oldWrite: repair.repairTailPointer(scene.version),
            prepareRefused: await application.get('editorCanvasRepair').prepare()
                .then(() => false, error => error?.name === 'AbortError'),
        };
    });
    expect(afterClose).toEqual({oldRead: undefined, oldWrite: false, prepareRefused: true});
});

test('撤销项目插件的编辑器登记后卸载画布并释放会话', async ({page}) => {
    await page.goto('/designer?id=unregister-project');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const application = await startApplication();
        await application.stopPlugin('editor-subprojects');
        await application.stopPlugin('editor-shortcuts');
        await application.stopPlugin('editor-project-save');
        await application.stopPlugin('editor-project-auto-save');
        await application.stopPlugin('editor-project-import');
        await application.stopPlugin('editor-project-export');
        await application.stopPlugin('editor-project-release');
        await application.stopPlugin('editor-project');
    });
    await expect(page.locator('.datavisool-designer-main-editor')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => Boolean(window.DATAVISOOL_ENV?.currentManager))).toBe(false);
    expect(await page.evaluate(() => Boolean(window.DATAVISOOL_ENV?.editorLoader))).toBe(false);

    await navigate(page, '/preview?id=unregister-project');
    await expect(page.locator('.datavisool-project-view')).toHaveCSS('width', '840px', {timeout: projectViewTimeout});
});

test('数据源插件可登记配置、试跑和取数，API 保留旧项目字段', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    const id = 'data-source-fixture';
    const apiData = {url: '/source-fixture/#{city}', method: 'get', params: {city: '#{city}'}};
    const project = {
        ...editingProject,
        layerManager: {
            layerHeader: id, layerTail: id,
            layerConfigs: {[id]: {id, name: id, type: 'BaseText', width: 240, height: 80, x: 280, y: 150}},
            elemConfigs: {[id]: {base: {id, name: id, type: 'BaseText'}, data: {sourceType: 'api', apiData, value: '已保存'}}},
        },
        globalVariableManager: {globalVariables: {city: {id: 'city', key: 'city', value: 'hangzhou'}}},
    };
    let extensionConfig: object | undefined;
    await page.route('**/api/project/getProjectData/*', route => {
        const projectId = new URL(route.request().url()).pathname.split('/').at(-1);
        const data = structuredClone(project);
        if (projectId === 'extension' && extensionConfig) {
            Object.assign(data.layerManager.elemConfigs[id], {data: extensionConfig});
        }
        return route.fulfill({json: {code: 200, msg: '', data: {id: projectId, name: id, dataJson: JSON.stringify(data)}}});
    });
    await page.route('**/api/release/getReleaseData', route => route.fulfill({
        json: {code: 200, msg: '', data: {name: id, dataJson: JSON.stringify({projectJson: JSON.stringify(project)})}},
    }));
    const requests: string[] = [];
    await page.route('**/source-fixture/**', route => {
        requests.push(new URL(route.request().url()).pathname + new URL(route.request().url()).search);
        return route.fulfill({json: '来自 API'});
    });
    await page.route('**/src/index.tsx', route => route.abort());
    await page.goto('/designer?id=' + id);
    await page.evaluate(async componentId => {
        await import(/* @vite-ignore */ '/src/index.less');
        const {createAppPlugins} = await import(/* @vite-ignore */ '/src/bootstrap/appPlugins.ts');
        const {createAppRuntime, mountAppRuntime} = await import(/* @vite-ignore */ '/src/bootstrap/createAppRuntime.ts');
        let editDuringSave: (() => void) | undefined;
        const extension = {
            id: 'test-data-source',
            version: '0.1.0',
            requires: ['dataSources'],
            provides: [],
            activate(context) {
                context.onDispose(context.dataSources.registerSource({
                    sourceType: 'fixture',
                    label: '测试数据源',
                    Editor: ({save, prepareTest, publishTestResult}) => window.React.createElement(
                        'button', {type: 'button', onClick: () => {
                            const result = prepareTest({value: 'city'});
                            publishTestResult(result);
                            save({sourceType: 'fixture', fixtureData: {value: result}, value: '已保存扩展配置'}, result);
                            // This source enters the host save synchronously, which yields while normalizing the config.
                            editDuringSave?.();
                        }}, '试跑并保存测试数据源',
                    ),
                    prepareTest: (config, readVariable) => readVariable(config.value)?.value,
                    start: (config, context) => {
                        Object.assign(window, {testDataSourceStarted: true});
                        context.publish(config.fixtureData.value);
                        return () => Object.assign(window, {testDataSourceAborted: context.signal.aborted});
                    },
                }));
            },
        };
        const runtime = await createAppRuntime([...createAppPlugins(), extension]);
        await mountAppRuntime(runtime, document.getElementById('root')!);
        Object.assign(window, {
            testDataSourceInspect: (id: string) => runtime.get('editorCanvas').select([id], 'context-menu', {kind: 'inspect', id}),
            testDataSourceSnapshot: () => window.DATAVISOOL_ENV.currentManager.getData().layerManager.elemConfigs[componentId].data,
            testDataSourceEditDuringSave: async (value: string) => {
                const domain = await runtime.get('editorCanvas').prepareInspectorDomain();
                const controller = domain.createControllerFacade(componentId);
                if (!controller) throw new Error('The data source fixture is no longer available.');
                editDuringSave = () => {
                    editDuringSave = undefined;
                    controller.update({data: {fixtureData: {value}}}, {reRender: false});
                };
            },
            testDataSourceStop: () => runtime.stopPlugin('test-data-source'),
            testDataSourceNavigate: (path: string) => runtime.get('router').navigate(path),
        });
    }, id);
    const text = page.locator('.base-text-component');
    await expect(text).toHaveText('已保存', {timeout: projectViewTimeout});
    expect(requests).toEqual([]);
    await page.evaluate(id => (window as any).testDataSourceInspect(id), id);
    await page.getByRole('button', {name: '数据', exact: true}).click();
    await page.getByRole('button', {name: '测试', exact: true}).click();
    await expect.poll(() => requests.length).toBe(1);
    await expect(text).toHaveText('来自 API');
    const readSnapshot = () => page.evaluate(() => (window as any).testDataSourceSnapshot());
    expect(await readSnapshot()).toMatchObject({sourceType: 'api', apiData});

    await page.locator('#datavisool-config-panel .data-config').getByRole('combobox').first().click();
    await page.getByRole('option', {name: '测试数据源', exact: true}).click();
    const testAndSave = page.getByRole('button', {name: '试跑并保存测试数据源'});
    await testAndSave.click();
    await expect.poll(readSnapshot).toMatchObject({sourceType: 'fixture', fixtureData: {value: 'hangzhou'}});
    extensionConfig = await readSnapshot();
    await test.step('保存期间修改的数据源配置不会被旧提交覆盖', async () => {
        await page.evaluate(() => (window as any).testDataSourceEditDuringSave('shanghai'));
        await testAndSave.click();
        expect(await readSnapshot()).toMatchObject({sourceType: 'fixture', fixtureData: {value: 'shanghai'}, value: 'hangzhou'});
    });
    await page.evaluate(() => (window as any).testDataSourceNavigate('/preview?id=extension'));
    await expect(page.locator('.datavisool-project-view').locator(text)).toHaveText('hangzhou', {timeout: projectViewTimeout});
    expect(await page.evaluate(() => (window as any).testDataSourceStarted)).toBe(true);
    await page.evaluate(() => (window as any).testDataSourceStop());
    expect(await page.evaluate(() => (window as any).testDataSourceAborted)).toBe(true);
    expect(await readSnapshot()).toMatchObject({sourceType: 'fixture', fixtureData: {value: 'hangzhou'}});

    const views = [
        {path: '/preview?id=' + id, selector: '.datavisool-project-view'},
        {path: '/release/' + Buffer.from('published').toString('base64'), selector: '.datavisool-project-release'},
    ];
    for (const {path, selector} of views) {
        await page.evaluate(to => (window as any).testDataSourceNavigate(to), path);
        await expect(page.locator(selector).locator(text)).toHaveText('来自 API', {timeout: projectViewTimeout});
    }
    expect(requests).toEqual(Array(3).fill('/source-fixture/hangzhou?city=hangzhou'));
});

test('Agent 工作台拦截纯文字型号粘贴图片，切换型号后移除图片即可发送文字', async ({page}) => {
    const connection = {id:'8',name:'工作账号',provider:'compatible',defaultVariant:'text',variants:[
        {modelId:'text',displayName:'文字型号',enabled:true,vision:false},
        {modelId:'vision',displayName:'图片型号',enabled:true,vision:true},
    ]};
    let uploads = 0;
    const submissions: unknown[] = [];
    await page.route('**/api/ai*/**', route => {
        const path = new URL(route.request().url()).pathname;
        const body = route.request().postDataJSON() ?? {};
        let data: unknown = [];
        if (path.endsWith('configuredList')) data = [connection];
        if (path.endsWith('/thread/create')) data = {...body,status:'active'};
        if (path.endsWith('/attachment/upload')) {
            uploads++;
            data = {attachmentId:'image-1',url:body.dataUrl,originalName:'chart.png',mimeType:'image/png'};
        }
        if (path.endsWith('/task/submit')) {
            submissions.push(body);
            data = {...body,turnId:'turn-1',runId:'run-1',turnStatus:'completed'};
        }
        return route.fulfill({json:{code:200,msg:'',data}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:projectViewTimeout});
    await page.getByRole('button',{name:'Agent 工作台',exact:true}).click();
    const workbench = page.locator('.agent-workbench');
    const prompt = workbench.locator('textarea');
    const image = workbench.getByAltText('chart.png');
    const paste = () => prompt.evaluate(el => {
        const clipboardData = new DataTransfer();
        clipboardData.items.add(new File(['image'], 'chart.png', {type:'image/png'}));
        el.dispatchEvent(new ClipboardEvent('paste', {clipboardData,bubbles:true,cancelable:true}));
    });
    const select = async (name: string) => {
        await workbench.locator('.aw-model').click();
        await workbench.locator('.aw-popup').getByRole('button',{name:new RegExp(name)}).click();
    };
    await expect(workbench.getByTitle('附加图片')).toBeDisabled();
    await prompt.fill('检查柱状图颜色');
    await paste();
    const warning = page.getByText('当前型号不支持图片，请切换型号或只发送文字', {exact:true});
    await expect(warning).toBeVisible();
    await expect(image).toHaveCount(0);
    expect(uploads).toBe(0);
    await select('图片型号');
    await paste();
    await expect(image).toBeVisible();
    expect(uploads).toBe(1);
    await select('文字型号');
    await expect(warning).toHaveCount(0);
    await prompt.press('Enter');
    await expect(warning).toBeVisible();
    await expect(prompt).toHaveValue('检查柱状图颜色');
    expect(submissions).toHaveLength(0);
    await image.click();
    await expect(image).toHaveCount(0);
    await workbench.getByRole('button',{name:'发送',exact:true}).click();
    await expect.poll(() => submissions.length).toBe(1);
    expect(submissions[0]).toMatchObject({runtimeModelId:'text',inputText:'检查柱状图颜色',attachments:[],context:{attachments:[]}});
});

test('Agent 工作台运行时仅显示停止按钮，支持追加要求和中断恢复，等待时扫光并更新上下文环', async ({page}) => {
    const connection = {id:'8',name:'工作账号',provider:'compatible',defaultVariant:'demo',variants:[
        {modelId:'demo',displayName:'演示模型',enabled:true,contextWindow:64000,tools:true},
    ]};
    let thread: Record<string,unknown> | undefined;
    let task: {threadId:string; turnStatus:string; runId:string; [key:string]:unknown};
    let waiting = true;
    let interrupted = false;
    let releaseStop!: () => void;
    const stopResponse = new Promise<void>(resolve => { releaseStop = resolve; });
    const calls: Record<string,unknown>[] = [];
    await page.route('**/api/ai*/**', async route => {
        const path = new URL(route.request().url()).pathname;
        const body = route.request().postDataJSON() ?? {};
        let data: unknown = [];
        if (path.endsWith('configuredList')) data = [connection];
        if (path.endsWith('/thread/create')) data = thread = {...body,status:'active'};
        if (path.endsWith('/thread/list') && thread) data = [thread];
        if (path.endsWith('/task/submit')) {
            data = task = {projectId:body.projectId,threadId:body.threadId,requestId:body.requestId,turnId:'turn-1',
                runId:'run-1',turnStatus:'waiting_frontend_tool',inputText:body.inputText,workspaceScope:body.context.canvasSnapshot.workspaceScope,
                usage:{inputTokens:6900,outputTokens:140,activeContextTokens:7040,contextCapacityTokens:64000}};
        }
        if (path.endsWith('/task/status')) data = task;
        if (path.endsWith('/turn/list') && task) data = [{...task,status:task.turnStatus,recoverable:task.turnStatus==='interrupted'}];
        if (path.endsWith('/task/events') && body.runId==='run-1') {
            if (!waiting && task.turnStatus === 'waiting_frontend_tool') task.turnStatus = 'running';
            if (interrupted && task.runId === body.runId) task.turnStatus = 'interrupted';
            data = [
                {...task,eventId:'wait',sequence:1,type:'approval.required',payload:{status:'waitingFrontendTool'}},
                ...(!waiting ? [{...task,eventId:'resume',sequence:2,type:'turn.resumed',payload:{}}] : []),
                ...(task.turnStatus==='interrupted' ? [{...task,eventId:'interrupted',sequence:3,type:'run.interrupted',payload:{}}] : []),
            ].filter(event => event.sequence > body.cursor);
        }
        if (/\/task\/(steer|pause|resume|cancel)$/.test(path)) {
            calls.push({action:path.split('/').at(-1),...body});
            if (path.endsWith('/resume')) task = {...task,turnStatus:'running',runId:'run-2'};
            if (path.endsWith('/cancel')) {
                await stopResponse;
                task.turnStatus = 'cancelled';
            }
            data = task;
        }
        return route.fulfill({json:{code:200,msg:'',data}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:projectViewTimeout});
    await page.getByRole('button',{name:'Agent 工作台',exact:true}).click();
    const workbench = page.locator('.agent-workbench');
    const input = workbench.locator('.aw-input');
    const button = (name:string) => input.getByRole('button',{name,exact:true});
    const prompt = input.locator('textarea');
    const context = input.locator('.aw-permission + .aw-context');
    await expect(workbench.locator('.aw-compose').getByRole('button',{name:'整个画布'})).toHaveCount(0);
    await expect(context).toHaveText('0%');
    await expect(context.locator('circle')).toHaveCount(1);
    await expect(button('发送')).toBeDisabled();
    await prompt.fill('隐藏这个图表横坐标上的网格线');
    await expect(button('发送')).toBeEnabled();
    await input.screenshot({path:test.info().outputPath('send.png')});
    await button('发送').click();
    const notice = workbench.getByText('正在等待前端工具返回',{exact:true});
    await expect(notice).toBeVisible();
    await expect(notice).toHaveCSS('animation-duration','2s');
    await expect(notice).toHaveCSS('animation-timing-function',/^steps\(48(, end)?\)$/);
    await expect(notice).toHaveCSS('background-clip','text');
    const offset = await notice.evaluate(el => getComputedStyle(el).backgroundPositionX);
    await expect.poll(() => notice.evaluate(el => getComputedStyle(el).backgroundPositionX)).not.toBe(offset);
    await expect(workbench.locator('.aw-compose > .aw-row')).toHaveCount(0);
    const expectOnlyStop = async () => {
        await expect(input.locator('.aw-actions button')).toHaveCount(1);
        await expect(button('停止')).toBeEnabled();
        await expect(button('暂停')).toHaveCount(0);
    };
    await expectOnlyStop();
    await expect(context).toHaveText('11%');
    await expect(context.locator('circle').last()).toHaveAttribute('stroke-dasharray','11 100');
    await workbench.locator('main').screenshot({path:test.info().outputPath('waiting.png')});
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect(notice).toHaveCSS('animation-name','none');
    await expect(notice).toBeVisible();
    waiting = false;
    await expect(notice).toHaveCount(0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await expect(workbench.getByText('正在执行',{exact:true})).toHaveCSS('animation-duration','2s');
    await expectOnlyStop();
    await input.screenshot({path:test.info().outputPath('running.png')});
    await workbench.getByTitle('收起会话').click();
    await page.setViewportSize({width:320,height:700});
    await prompt.fill('保留横坐标文字');
    for (const name of ['停止','追加要求']) await button(name).click({trial:true,timeout:3000});
    await expect(button('暂停')).toHaveCount(0);
    await expect(context).toBeInViewport({ratio:1});
    await workbench.locator('main').screenshot({path:test.info().outputPath('steer-320.png')});
    await button('追加要求').click();
    await expect(prompt).toHaveValue('');
    await expectOnlyStop();
    interrupted = true;
    await expect(button('恢复任务')).toBeEnabled();
    await expect(button('停止')).toHaveCount(0);
    await workbench.locator('.aw-compose').screenshot({path:test.info().outputPath('interrupted.png')});
    await button('恢复任务').click();
    await expectOnlyStop();
    await button('停止').click();
    await expect(button('正在停止')).toBeDisabled();
    releaseStop();
    await expect(button('发送')).toBeDisabled();
    await expect(button('恢复任务')).toHaveCount(0);
    const scope = {projectId:'10',threadId:thread?.threadId,turnId:'turn-1'};
    expect(calls).toMatchObject([
        {...scope,action:'steer',runId:'run-1',inputText:'保留横坐标文字'},
        {...scope,action:'resume',previousRunId:'run-1'},
        {...scope,action:'cancel',runId:'run-2'},
    ]);
});

test('Agent 工作台按帧顺序显示多段回复，批量完成和切换历史时始终只有一个输出光标', async ({page}) => {
    const first = '我先确认当前选中的是哪个组件，然后读取它的实时配置。';
    const second = '当前选中的是区域营收排行条形图。接下来检查网格线样式。';
    const prefix = '检查完成，已确认横坐标上的网格线配置。';
    const final = prefix + '我已经隐藏了网格线，保留了横坐标的文字和纵坐标的原始设置，你可以在右侧预览修改后的效果。';
    const connection = {id:'8',name:'演示',provider:'compatible',defaultVariant:'model',variants:[
        {modelId:'model',displayName:'测试模型',enabled:true,tools:true},
    ]};
    let thread: Record<string,unknown> | undefined;
    let task: Record<string,unknown> | undefined;
    let stage = 0;
    const events = [
        ['assistant.message.delta','a',first],
        ['assistant.message.completed','a',first],
        ['assistant.message.delta','b',second.slice(0,12)],
        ['assistant.message.delta','b',second.slice(12)],
        ['assistant.message.completed','b',second],
        ['tool.requested','tool',''],
        ['tool.completed','tool',''],
        ['assistant.message.delta','c',prefix],
        ['assistant.message.delta','c',final.slice(prefix.length)],
        ['assistant.message.completed','c',final],
        ['run.completed','',''],
    ];
    await page.route('**/api/ai*/**', route => {
        const path = new URL(route.request().url()).pathname;
        const body = route.request().postDataJSON() ?? {};
        let data: unknown = [];
        if (path.endsWith('configuredList')) data = [connection];
        if (path.endsWith('/thread/create')) data = thread = {...body,status:'active'};
        if (path.endsWith('/thread/list') && thread) data = [thread];
        if (path.endsWith('/task/submit')) {
            data = task = {projectId:body.projectId,threadId:body.threadId,requestId:body.requestId,
                turnId:'turn-smooth',runId:'run-smooth',turnStatus:'running',inputText:body.inputText};
        }
        if (path.endsWith('/task/events') && task) {
            data = events.map(([type,itemId,text],i) => ({...task,sequence:i+1,eventId:'e'+i,type,
                payload:itemId==='tool' ? {name:'get_current_canvas_selection',requestId:itemId} : {itemId,text}}))
                .slice(body.cursor,[3,7,8,11][stage]);
            if (stage===3) task.turnStatus = 'completed';
        }
        if (path.endsWith('/task/status')) data = task;
        if (path.endsWith('/turn/list') && task) data = [{...task,status:task.turnStatus}];
        if (path.endsWith('/item/list') && task?.turnStatus==='completed') {
            data = [first,second,final].map((text,i) => ({itemId:'abc'[i],turnId:body.turnId,
                type:'assistant_message',sequence:i+1,content:{text}}));
        }
        return route.fulfill({json:{code:200,msg:'',data}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:projectViewTimeout});
    await page.getByRole('button',{name:'Agent 工作台',exact:true}).click();
    const workbench = page.locator('.agent-workbench');
    const area = workbench.locator('.aw-messages');
    const replies = area.locator('article > div');
    const cursors = area.locator('[class*="streamingCursor"]');
    await workbench.evaluate(el => {
        const samples: {texts:string[]; cursors:number; tailTop?:number}[] = [];
        const sample = () => {
            const rows = el.querySelectorAll('.aw-messages article > div');
            samples.push({texts:Array.from(rows,node => node.textContent ?? ''),
                tailTop:el.querySelector('.aw-status') ? rows[2]?.getBoundingClientRect().top : undefined,
                cursors:el.querySelectorAll('[class*="streamingCursor"]').length});
            if (el.isConnected) requestAnimationFrame(sample);
        };
        sample();
        Object.assign(el,{samples});
    });
    await workbench.locator('textarea').fill('检查横坐标的网格线');
    await workbench.getByRole('button',{name:'发送',exact:true}).click();
    await expect(replies).toHaveText([first,second.slice(0,12)]);
    await expect(cursors).toHaveCount(1);
    await expect(area.locator('article').last().locator('[class*="streamingCursor"]')).toHaveCount(1);
    await area.screenshot({path:test.info().outputPath('one-cursor.png')});
    stage = 1;
    await expect(replies).toHaveText([first,second]);
    await expect(area.locator('summary')).toContainText('读取当前选区');
    await expect(cursors).toHaveCount(0);
    stage = 2;
    await expect(replies.last()).toHaveText(prefix);
    stage = 3;
    await expect(area.getByRole('button',{name:'从此处分叉'})).toHaveCount(3);
    await expect(replies).toHaveText([first,second,final]);
    await expect(cursors).toHaveCount(0);
    const samples = await workbench.evaluate(el => (el as HTMLElement & {samples:{texts:string[]; cursors:number; tailTop?:number}[]}).samples);
    expect(Math.max(...samples.map(s => s.cursors))).toBe(1);
    const positions = samples.filter(s => s.texts[2] && s.tailTop != null).map(s => s.tailTop);
    expect(new Set(positions).size).toBe(1);
    for (const [i,text] of [first,second,final].entries()) {
        const values = samples.map(s => s.texts[i] ?? '');
        expect(values.every((v,j) => text.startsWith(v) && (!j || v.startsWith(values[j-1])))).toBe(true);
        expect(new Set(values).size).toBeGreaterThan(5);
        if (i===2) expect(new Set(values.filter(v => v.length>prefix.length)).size).toBeGreaterThan(4);
    }
    await workbench.getByRole('button',{name:'退出工作台'}).click();
    await page.getByRole('button',{name:'Agent 工作台',exact:true}).click();
    await expect(replies).toHaveText([first,second,final]);
    await expect(cursors).toHaveCount(0);
});

test('Agent 工作台拖动分隔线调整对话和画布宽度，支持还原并保留窄屏布局', async ({page}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await page.goto('/designer?id=10');
    const workbench = page.locator('.agent-workbench');
    const chat = workbench.locator('main');
    const review = workbench.locator('.aw-review');
    const divider = workbench.getByRole('separator', {name:'调整对话区宽度'});
    const open = async () => {
        await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
        await page.getByRole('button', {name:'Agent 工作台',exact:true}).click();
        await workbench.getByRole('button', {name:'画布审查',exact:true}).click();
        await expect(divider).toBeVisible();
    };
    const chatWidth = () => chat.evaluate(el => el.clientWidth);
    const drag = async (distance: number) => {
        const {x,y,width,height} = (await divider.boundingBox())!;
        await page.mouse.move(x + width / 2, y + height / 2);
        await page.mouse.down();
        await page.mouse.move(x + width / 2 + distance, y + height / 2, {steps: 6});
        await page.mouse.up();
    };
    await open();
    const original = await chatWidth();
    const sidebar = workbench.locator('.aw-left');
    const sidebarWidth = await sidebar.evaluate(el => el.clientWidth);
    await drag(160);
    await expect.poll(chatWidth).toBe(original + 160);
    await expect.poll(() => review.locator('.aw-surface').evaluate(el =>
        Math.abs(el.getBoundingClientRect().width - el.closest('.aw-viewport')!.clientWidth))).toBeLessThan(1);
    expect(await sidebar.evaluate(el => el.clientWidth)).toBe(sidebarWidth);
    await page.reload();
    await open();
    await expect.poll(chatWidth).toBe(original + 160);
    await divider.press('ArrowLeft');
    await expect.poll(chatWidth).toBe(original + 144);
    await review.locator('header').getByRole('button',{name:'放大'}).click();
    await expect(divider).toBeHidden();
    await review.getByRole('button',{name:'还原'}).click();
    await expect.poll(chatWidth).toBe(original + 144);
    await divider.press('End');
    await expect.poll(() => review.evaluate(el => el.offsetWidth)).toBe(460);
    await drag(-800);
    await expect.poll(chatWidth).toBe(360);
    await divider.dblclick();
    await expect.poll(chatWidth).toBe(original);
    await workbench.getByTitle('收起会话').click();
    const collapsed = await chatWidth();
    await drag(-100);
    await expect.poll(chatWidth).toBe(collapsed - 100);
    await workbench.screenshot({path:test.info().outputPath('review-split.png')});
    await page.setViewportSize({width:390,height:850});
    await expect(divider).toBeHidden();
    await expect(review).toBeInViewport({ratio:0.99});
    await page.setViewportSize({width:1440,height:900});
    await expect.poll(chatWidth).toBe(collapsed - 100);
    await workbench.getByRole('button',{name:'收起画布审查'}).click();
    await expect(divider).toHaveCount(0);
    await expect.poll(chatWidth).toBe(1440);
});

test('Agent 工作台在草稿内创建和选中组件，整批应用后一次撤销', async ({page}) => {
    test.setTimeout(75000);
    await page.setViewportSize({width: 1440,height:900});
    const row = {id:'8',name:'工作账号',provider:'compatible',defaultVariant:'demo',variants:[
        {modelId:'demo',displayName:'演示模型',enabled:true,contextWindow:64000,tools:true,vision:true},
        {modelId:'off',displayName:'已停用',enabled:false},
    ]};
    let thread: Record<string,unknown>;
    let request: any;
    let task: any;
    let receipt: any;
    await page.route('**/api/ai*/**', route => {
        const path = new URL(route.request().url()).pathname;
        const body = route.request().postDataJSON() ?? {};
        let data: unknown = [];
        if (path.endsWith('configuredList')) data = [row];
        if (path.endsWith('/thread/create')) data = thread = {...body,status:'active'};
        if (path.endsWith('/thread/list')) data = thread ? [thread] : [];
        if (path.endsWith('/task/submit')) {
            request = body;
            data = task = {projectId:body.projectId,threadId:body.threadId,requestId:body.requestId,turnId:'turn-1',runId:'run-1',turnStatus:'running'};
        }
        if (path.endsWith('/task/status')) data = task;
        if (path.endsWith('/turn/list') && task && receipt) data = [
            {...task,inputText:'创建两个色块',status:'completed',usage:{activeContextTokens:4800,contextCapacityTokens:64000}}];
        if (path.endsWith('/item/list') && receipt) data = [
            {itemId:'input',turnId:task.turnId,type:'user_message',content:{text:'创建两个色块'},sequence:1},
            {itemId:'reply',turnId:task.turnId,type:'assistant_message',content:{text:'已在草稿中创建「趋势」和「品类」两个色块。请在右侧审查，确认后再应用到画布。'},sequence:2}];
        if (path.endsWith('/task/events')) {
            const scope = {projectId:request.projectId,workspaceScope:request.context.canvasSnapshot.workspaceScope,
                review:true,reviewId:request.context.reviewId,draftRevision:0,permission:'default',targetIds:[]};
            const operationId = 'create-preview';
            const components = ['趋势','品类'].map((name,i) => ({id:'block-'+i,name,type:'BaseColorBlock',x:30+i*380,y:70,width:320,height:210,useDefaultConfig:true}));
            data = [{...task,eventId:'event-1',sequence:1,type:'frontend.effect.requested',payload:{operationType:'create_canvas_components',
                operationId,operationFingerprint:'create-1',request:{agentScope:scope,components}}},
                ...(receipt ? [{...task,eventId:'event-2',sequence:2,type:'run.completed',payload:{}}] : [])].filter(e => e.sequence > body.cursor);
        }
        if (path.endsWith('/operation/complete')) {
            receipt = body;
            task.turnStatus = 'completed';
            data = true;
        }
        return route.fulfill({json:{code:200,msg:'',data}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.getByRole('button',{name:'Agent 工作台',exact:true}).click();
    const workbench = page.locator('.agent-workbench');
    await expect(workbench).toBeVisible();
    await expect(workbench).toContainText('项目 10');
    await workbench.getByText('演示模型 · 工作账号').click();
    await expect(workbench.getByText('已停用')).toHaveCount(0);
    await workbench.locator('textarea').fill('创建两个色块');
    await workbench.getByRole('button',{name:'发送',exact:true}).click();
    await expect.poll(() => receipt,{timeout:12000}).toMatchObject({status:'applied',result:{reviewOnly:true,status:'draft-staged',layerCount:2}});
    expect(request.context.frontendTools).toEqual(expect.arrayContaining(['inspect_canvas_changes','patch_canvas_components','get_current_canvas_selection']));
    expect(request.context.frontendDefinitions.map((item: any) => item.name)).toContain('inspect_canvas_changes');
    await expect(page.locator('#designer-ds-content [data-layer-transform]')).toHaveCount(0);
    const hits = workbench.locator('.aw-hotspot');
    await expect(hits).toHaveCount(2);
    await hits.first().click();
    await hits.last().click({modifiers:['Shift']});
    await expect(workbench.locator('.aw-review')).toContainText('已选 2 个组件');
    await expect(workbench.locator('.aw-surface [data-layer-transform]')).toHaveCount(2);
    await workbench.getByRole('button',{name:'修改前',exact:true}).click();
    await expect(workbench.locator('.aw-surface [data-layer-transform]')).toHaveCount(0);
    await workbench.getByRole('button',{name:'草稿',exact:true}).click();
    await expect(workbench.locator('.aw-surface [data-layer-transform]')).toHaveCount(2);
    await expect(workbench.locator('main > header')).toContainText('创建两个色块');
    await expect(workbench.locator('.aw-messages')).toContainText('已在草稿中创建');
    await expect(workbench.locator('.aw-context')).toHaveText('8%');
    await page.screenshot({path:test.info().outputPath('agent-review.png')});
    await workbench.getByRole('button',{name:'应用整屏草稿'}).click();
    await expect(workbench).toContainText('已应用到画布，尚未保存');
    await expect(page.locator('#designer-ds-content [data-layer-transform]')).toHaveCount(2);
    let saves = 0;
    await page.route('**/api/project/update', route => route.fulfill({json:{code:200,msg:'',data:++saves > 1}}));
    const save = workbench.getByRole('button',{name:'保存项目',exact:true});
    await save.click();
    await expect(workbench.locator('.aw-review footer')).toContainText('保存失败，尚未保存');
    await save.click();
    await expect(workbench.locator('.aw-review footer span').first()).toHaveText('已保存');
    expect(saves).toBe(2);
    await workbench.getByRole('button',{name:'撤销本次应用'}).click();
    await expect(workbench).toContainText('已撤销本次应用，尚未保存');
    await expect(page.locator('#designer-ds-content [data-layer-transform]')).toHaveCount(0);
});

test('模型资源插件只读搜索支持分页、重命名和压缩包入口，Agent 工作台停用后仍可使用', async ({page}) => {
    const requests: unknown[] = [];
    await page.route('**/api/model/page', route => {
        const body = route.request().postDataJSON();
        requests.push({body, authorization: route.request().headers().authorization});
        const records = body.searchValue ? [] : [
            {name: '模型包.zip', url: '/static/models/parts/Main.GLTF'},
            {name: '设备.glb', url: '/static/models/asset.FBX?v=1'},
            {name: '外壳', url: '/static/models/shell.obj'},
        ];
        return route.fulfill({json: {code: 200, msg: '', data: {
            records, current: body.current, size: body.size, total: body.searchValue ? 0 : 24,
        }}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const result = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        const tools = app.get('agentTools');
        const tool = tools.get('search_3d_models');
        const signal = new AbortController().signal;
        const list = await tool.execute({page: 2}, {}, signal);
        await app.stopPlugin('editor-ai');
        const retained = app.get('agentTools') === tools && tools.get(tool.name) === tool;
        const empty = await tools.get(tool.name).execute({query: '  不存在  '}, {}, signal);
        await app.stopPlugin('agent-tools');
        return {list, empty, retained, withdrawn: !tools.get(tool.name)};
    });
    expect(requests).toEqual([
        {body: {current: 2, size: 10, searchValue: null}, authorization: 'Bearer fixture-token'},
        {body: {current: 1, size: 10, searchValue: '不存在'}, authorization: 'Bearer fixture-token'},
    ]);
    expect(result.list).toMatchObject({models: [{format: 'gltf'}, {format: 'fbx'}, {format: 'obj'}], page: 2, hasMore: true});
    expect(result.empty).toEqual({models: [], page: 1, total: 0, hasMore: false});
    expect(result.retained).toBe(true);
    expect(result.withdrawn).toBe(true);
});

test('Agent 工作台自动发现第三方工具，按注册信息执行并在撤回后保留历史标题', async ({page}) => {
    let task: any, thread: any, submitted: any, receipt: any;
    const name = 'lookup_station';
    const title = '查询换乘站';
    await page.route('**/api/ai*/**', route => {
        const path = new URL(route.request().url()).pathname;
        const body = route.request().postDataJSON() ?? {};
        let data: unknown = [];
        if (path.endsWith('configuredList')) data = [{id: '8', name: '工作账号', provider: 'compatible',
            defaultVariant: 'demo', variants: [{modelId: 'demo', displayName: '演示模型', enabled: true, contextWindow: 64000, tools: true}]}];
        if (path.endsWith('/thread/create')) data = thread = {...body, status: 'active'};
        if (path.endsWith('/thread/list')) data = thread ? [thread] : [];
        if (path.endsWith('/task/submit')) {
            submitted = body.context;
            data = task = {projectId: body.projectId, threadId: body.threadId, requestId: body.requestId,
                turnId: 'plugin-turn', runId: 'plugin-run', turnStatus: 'running'};
        }
        if (path.endsWith('/task/status')) data = task;
        if (path.endsWith('/task/events')) {
            const agentScope = {projectId: task.projectId, workspaceScope: submitted.canvasSnapshot.workspaceScope,
                review: true, reviewId: submitted.reviewId, draftRevision: 0, permission: 'read', targetIds: []};
            const event = (sequence: number, type: string, payload: object) =>
                ({...task, sequence, eventId: 'station-' + sequence, type, payload});
            const events = [event(1, 'tool.requested', {name, requestId: 'call', arguments: '{}'}),
                event(2, 'frontend.effect.requested', {operationId: 'station', operationType: name,
                    request: {agentScope, station: '东湖路'}})];
            if (task.turnStatus === 'completed') events.push(event(3, 'run.completed', {}));
            data = events.filter(event => event.sequence > body.cursor);
        }
        if (path.endsWith('/operation/complete')) { receipt = body; data = true; }
        if (task?.turnStatus === 'completed' && path.endsWith('/turn/list'))
            data = [{...task, inputText: '查换乘站', status: 'completed', createdAt: 123}];
        if (task?.turnStatus === 'completed' && path.endsWith('/item/list')) {
            const presentation = submitted.toolPresentations[name];
            const item = (sequence: number, type: string, value: object) => ({type, sequence, turnId: task.turnId,
                itemId: 'result' + sequence, createdAt: sequence * 1000, content: {requestId: 'call', name, presentation, ...value}});
            data = [item(1, 'tool_call', {arguments: '{}'}), item(2, 'tool_result', {result: receipt.result}),
                item(3, 'assistant_message', {text: '已查到换乘站。'})];
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.getByRole('button', {name: 'Agent 工作台', exact: true}).click();
    const workbench = page.locator('.agent-workbench');
    await workbench.locator('textarea').fill('查换乘站');
    await page.evaluate(async ({name, title}) => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        await app.registerPlugin({
            id: 'station-test', version: '1.0.0', requires: [], runtimeRequires: ['agentTools'], provides: [],
            activate(ctx) {
                ctx.onRuntimeService('agentTools', tools => tools.register({
                    name, executor: 'frontend', permission: 'read', description: '按站名查询',
                    presentation: {title, detail: '匹配站名'},
                    parameters: {type: 'object', properties: {station: {type: 'string'}}},
                    execute: (input, session) => ({station: input.station, canApply: 'acceptDraft' in session}),
                }));
            },
        });
    }, {name, title});
    await workbench.getByRole('button', {name: '发送', exact: true}).click();
    await expect.poll(() => receipt, {timeout: 15000}).toMatchObject({status: 'applied', result: {station: '东湖路', canApply: false}});
    expect(submitted.frontendTools).toContain(name);
    expect(submitted.frontendDefinitions.find((tool: any) => tool.name === name)).toEqual({
        name, executor: 'frontend', permission: 'read', description: '按站名查询',
        parameters: {type: 'object', properties: {station: {type: 'string'}}},
    });
    expect(submitted.toolPresentations[name]).toEqual({title, detail: '匹配站名'});
    await expect(workbench.locator('.aw-messages summary')).toContainText(title);
    expect(await page.evaluate(async name => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        await app.stopPlugin('station-test');
        return app.get('agentTools').snapshot().frontendTools.includes(name);
    }, name)).toBe(false);
    task.turnStatus = 'completed';
    await expect(workbench.locator('.aw-messages')).toContainText('已查到换乘站。');
    await expect(workbench.locator('.aw-messages summary')).toHaveText(title + ' · 1.0 秒');
});

test('Agent 工作台查询模型库，在草稿中创建和修改 3D 模型查看器，应用后可撤销', async ({page, context, baseURL}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const url = '/static/models/package/engine.GLB';
    await page.route('**' + url, route => route.fulfill({body: glb, contentType: 'model/gltf-binary'}));
    const searches: unknown[] = [];
    await page.route('**/api/model/page', route => {
        searches.push(route.request().postDataJSON());
        return route.fulfill({json: {code: 200, msg: '', data: {current: 1, size: 10, total: 1,
            records: [{name: '发动机.zip', url, userId: 'private', isCompressed: 1}]}}});
    });
    const receipts: Record<string, any> = {};
    let task: any, submitted: any, thread: any;
    await page.route('**/api/ai*/**', route => {
        const path = new URL(route.request().url()).pathname;
        const body = route.request().postDataJSON() ?? {};
        let data: unknown = [];
        if (path.endsWith('configuredList')) data = [{id: '8', name: '工作账号', provider: 'compatible',
            defaultVariant: 'demo', variants: [{modelId: 'demo', displayName: '演示模型', enabled: true, contextWindow: 64000, tools: true}]}];
        if (path.endsWith('/thread/create')) data = thread = {...body, status: 'active'};
        if (path.endsWith('/thread/list')) data = thread ? [thread] : [];
        if (path.endsWith('/task/submit')) {
            submitted = body.context;
            data = task = {projectId: body.projectId, threadId: body.threadId, requestId: body.requestId,
                turnId: 'model-turn', runId: 'model-run', turnStatus: 'running'};
        }
        if (path.endsWith('/task/status')) data = task;
        if (path.endsWith('/task/events')) {
            const agentScope = {projectId: task.projectId, workspaceScope: submitted.canvasSnapshot.workspaceScope,
                review: true, reviewId: submitted.reviewId, draftRevision: 0, permission: 'default', targetIds: []};
            const effect = (sequence: number, operationType: string, request: object) => ({
                ...task, eventId: 'model-' + sequence, sequence, type: 'frontend.effect.requested',
                payload: {operationId: operationType, operationFingerprint: 'fingerprint-' + sequence,
                    operationType, request: {agentScope, ...request}},
            });
            const model = receipts.search_3d_models?.result.models?.[0];
            const componentId = receipts.create_canvas_components?.result.componentBindings?.viewer;
            const events = [effect(1, 'get_component_catalog', {})];
            if (receipts.get_component_catalog) events.push(effect(2, 'search_3d_models', {query: '发动机'}));
            if (model) events.push(effect(3, 'create_canvas_components', {components: [{
                id: 'viewer', type: 'ThreeModel', name: '发动机', x: 220, y: 90, width: 400, height: 300,
                config: {style: {source: {url: model.url, format: model.format}, camera: {controls: {autoRotate: false}}}},
            }]}));
            if (componentId) events.push(effect(4, 'patch_canvas_components', {patches: [{
                componentId, componentType: 'ThreeModel', stylePatch: {style: {
                    camera: {controls: {interactive: true}}, display: {autoCenter: true}, animation: {speed: 0.5},
                }},
            }]}));
            if (receipts.patch_canvas_components) events.push({...task, eventId: 'model-end', sequence: 5, type: 'run.completed', payload: {}});
            data = events.filter(event => event.sequence > body.cursor);
        }
        if (path.endsWith('/operation/complete')) {
            receipts[body.operationId] = body;
            if (body.operationId === 'patch_canvas_components') task.turnStatus = 'completed';
            data = true;
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.getByRole('button', {name: 'Agent 工作台', exact: true}).click();
    const workbench = page.locator('.agent-workbench');
    await workbench.locator('textarea').fill('从资源库添加发动机模型，打开交互，动画半速播放');
    await workbench.getByRole('button', {name: '发送', exact: true}).click();
    await expect.poll(() => receipts.get_component_catalog?.result.components, {timeout: 15000})
        .toContainEqual(expect.objectContaining({componentType: 'ThreeModel', componentName: '3D 模型查看器'}));
    expect(submitted.frontendDefinitions).toContainEqual(expect.objectContaining({
        name: 'search_3d_models', permission: 'read', executor: 'frontend',
    }));
    await expect.poll(() => receipts.search_3d_models?.result).toEqual({
        models: [{name: '发动机.zip', url, format: 'glb'}], total: 1, page: 1, hasMore: false,
    });
    expect(searches).toEqual([{current: 1, size: 10, searchValue: '发动机'}]);
    await expect.poll(() => receipts.create_canvas_components).toMatchObject({status: 'applied', result: {reviewOnly: true, layerCount: 1}});
    await expect.poll(() => receipts.patch_canvas_components).toMatchObject({status: 'applied', result: {reviewOnly: true, failed: []}});
    const layers = page.locator('#designer-ds-content [data-layer-transform]');
    await expect(layers).toHaveCount(0);
    const draft = workbench.locator('.aw-surface [data-layer-transform] canvas');
    await expect(draft).toBeVisible({timeout: projectViewTimeout});
    await expect.poll(async () => (await measureRedMesh(draft)).pixels, {timeout: 15000}).toBeGreaterThan(40);
    await workbench.getByRole('button', {name: '应用整屏草稿'}).click();
    await expect(layers).toHaveCount(1);
    const config = await page.evaluate(async id => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const canvas = (await startApplication()).get('editorCanvas');
        return (await canvas.prepareInspectorDomain()).createControllerFacade(id)?.getConfig();
    }, receipts.create_canvas_components.result.componentBindings.viewer);
    expect(config).toMatchObject({base: {type: 'ThreeModel'}, style: {source: {url, format: 'glb'},
        camera: {controls: {interactive: true, autoRotate: false}}, animation: {speed: 0.5}, display: {autoCenter: true}}});
    await workbench.getByRole('button', {name: '撤销本次应用'}).click();
    await expect(layers).toHaveCount(0);
});

test('Agent 工作台独立渲染、预览和丢弃分区草稿，41 个图层只合并一次', async ({page}) => {
    test.setTimeout(75000);
    await page.setViewportSize({width: 1440, height: 900});
    let thread: any, task: any, scope: any;
    let tools: string[] = [];
    const receipts: any[] = [];
    const events: any[] = [];
    const layout = ['top', 'flow', 'detail'].map((id, index) => ({id, x: 0, y: index * 160, width: 840, height: 160}));
    const render = (region: number, count: number, draftId?: string) => ({
        regionId: layout[region].id, interactive: false, incremental: !!draftId,
        ...(draftId ? {draftId} : {layout}),
        components: Array.from({length: count}, (_, i) => ({
            id: 'item-' + region + '-' + i, type: 'BaseColorBlock', useDefaultConfig: true,
            x: 8 + i % 9 * 92, y: layout[region].y + 8 + Math.floor(i / 9) * 76, width: 84, height: 66,
        })),
    });
    const send = (operationType: string, request: object) => {
        const sequence = events.length + 1;
        events.push({...task, sequence, eventId: 'draft-' + sequence, type: 'frontend.effect.requested',
            payload: {operationType, operationId: 'op-' + sequence, operationFingerprint: 'fp-' + sequence,
                request: {...request, agentScope: scope}}});
    };
    await page.route('**/api/ai*/**', route => {
        const path = new URL(route.request().url()).pathname;
        const body = route.request().postDataJSON() ?? {};
        let data: unknown = [];
        if (path.endsWith('configuredList')) data = [{id: '8', name: '工作账号', provider: 'openai', defaultVariant: 'demo',
            variants: [{modelId: 'demo', displayName: '演示模型', enabled: true, contextWindow: 64000, tools: true}]}];
        if (path.endsWith('/thread/create')) data = thread = {...body, status: 'active'};
        if (path.endsWith('/thread/list')) data = thread ? [thread] : [];
        if (path.endsWith('/task/submit')) {
            data = task = {projectId: body.projectId, threadId: body.threadId, requestId: body.requestId,
                turnId: 'partitions', runId: 'partitions', turnStatus: 'running'};
            tools = body.context.frontendTools;
            scope = {projectId: body.projectId, workspaceScope: body.context.canvasSnapshot.workspaceScope,
                review: true, reviewId: body.context.reviewId, draftRevision: 0, permission: 'default', targetIds: []};
            send('render_draft', render(0, 1));
        }
        if (path.endsWith('/task/status')) data = task;
        if (path.endsWith('/task/events')) data = events.filter(event => event.sequence > body.cursor);
        if (path.endsWith('/operation/complete')) {
            receipts.push(body);
            const draftId = receipts[3]?.result.draftId;
            switch (receipts.length) {
                case 1: send('preview_draft', {draftId: body.result.draftId, expectedDraftRevision: 1}); break;
                case 2: send('discard_canvas_draft', {}); break;
                case 3: send('render_draft', render(0, 18)); break;
                case 4: send('render_draft', render(1, 9, draftId)); break;
                case 5: send('render_draft', render(2, 14, draftId)); break;
                case 6: send('preview_draft', {draftId, expectedDraftRevision: 2}); break;
                case 7: send('preview_draft', {draftId, expectedDraftRevision: 3}); break;
                case 8:
                    task.turnStatus = 'completed';
                    events.push({...task, eventId: 'done', sequence: 9, type: 'run.completed', payload: {}});
            }
            data = true;
        }
        return route.fulfill({json: {code: 200, msg: '', data}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    await page.getByRole('button', {name: 'Agent 工作台', exact: true}).click();
    const workbench = page.locator('.agent-workbench');
    await workbench.locator('textarea').fill('分区生成总览，合并为一份待审查草稿');
    await workbench.getByRole('button', {name: '发送', exact: true}).click();
    await expect.poll(() => receipts.length, {timeout: 25000}).toBe(8);
    expect(tools).toEqual(expect.arrayContaining(['render_draft', 'preview_draft', 'discard_canvas_draft']));
    expect(receipts[0].result).toMatchObject({status: 'draft-rendered', revision: 1, layerCount: 1});
    expect(receipts[1].result).toMatchObject({code: 'draft_incomplete', missingRegionIds: ['flow', 'detail']});
    expect(receipts[2].result).toMatchObject({status: 'draft-cleared', cleared: true, draftId: receipts[0].result.draftId});
    expect(receipts.slice(3, 6).map(({result}) => [result.revision, result.layerCount])).toEqual([[1, 18], [2, 27], [3, 41]]);
    expect(receipts[6].result).toMatchObject({code: 'draft_revision_conflict', currentRevision: 3});
    expect(receipts[7].result).toMatchObject({status: 'draft-staged', reviewOnly: true, revision: 3, layerCount: 41});
    expect(Object.keys(receipts[7].result.componentBindings)).toHaveLength(41);
    const canvas = page.locator('#designer-ds-content [data-layer-transform]');
    await expect(canvas).toHaveCount(0);
    await expect(workbench.locator('.aw-hotspot')).toHaveCount(41);
    await workbench.getByRole('button', {name: '应用整屏草稿'}).click();
    await expect(canvas).toHaveCount(41);
    await workbench.getByRole('button', {name: '撤销本次应用'}).click();
    await expect(canvas).toHaveCount(0);
});

test('Agent 工作台的模型管理按连接分组并只测试所选型号',async({page})=>{
    await page.setViewportSize({width:1440,height:900});
    const variants = ['demo','small'].map(modelId => ({modelId,displayName:modelId,enabled:true,contextWindow:32000,tools:true,streaming:true}));
    let row:any = {id:'5',name:'工作账号',provider:'openai',providerLabel:'OpenAI',baseUrl:'https://example.test/v1',
        enabled:1,hasApiKey:true,defaultVariant:'demo',variants};
    await page.route('**/api/aiModel/**',route=>{
        const url = new URL(route.request().url());
        if (url.pathname.endsWith('/test')) {
            expect(url.searchParams.get('modelId')).toBe('small');
            row.variants[1] = {...row.variants[1],passed:true,elapsedMs:26};
        }
        if (url.pathname.endsWith('/update')) row = route.request().postDataJSON();
        return route.fulfill({json:{code:200,msg:'',data:url.pathname.endsWith('pageList') ? {records:[row],total:1} : true}});
    });
    await page.goto('/home/aiModel');
    await expect(page.getByRole('heading',{name:'AI模型管理',exact:true})).toBeVisible({timeout:20000});
    const table = page.getByRole('table');
    await expect(table.getByText('未测试')).toHaveCount(2);
    await table.getByText('测试连接').last().click();
    await expect(table).toContainText('26 ms');
    await expect(table.getByText('未测试')).toHaveCount(1);
    await table.locator('summary').last().click();
    await table.getByText('设为默认').click();
    await expect.poll(()=>row.defaultVariant).toBe('small');
    await table.getByRole('switch',{name:'small'}).click();
    await expect.poll(()=>row.defaultVariant).toBeNull();
    await page.screenshot({path:test.info().outputPath('agent-models.png')});
    await page.getByText('添加型号',{exact:true}).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('模型 ID').fill('custom');
    await dialog.getByText('保存',{exact:true}).click();
    await expect(table).toContainText('custom');
});

test('添加型号按当前连接实时获取，重试和切换账号不混入旧列表或覆盖输入', async ({page}) => {
    const rows = ['工作账号', '个人账号'].map((name, index) => ({
        id: String(index + 1), name, provider: 'openai', providerLabel: 'OpenAI', enabled: 1, hasApiKey: true, variants: [],
    }));
    const requests: string[] = [];
    let finishFirst!: () => void;
    const first = new Promise<void>(resolve => { finishFirst = resolve; });
    await page.route('**/api/aiDriven/model/providers', route => route.fulfill({json: {code: 200, msg: '', data: [
        {provider: 'openai', models: [{modelName: 'preset-only'}, {modelName: 'work', label: '工作模型', contextWindowTokens: 64000}]},
    ]}}));
    await page.route('**/api/aiModel/pageList', route => route.fulfill({json: {code: 200, msg: '', data: {records: rows, total: 2}}}));
    await page.route('**/api/aiModel/availableModels?*', async route => {
        const url = new URL(route.request().url());
        requests.push(url.search);
        const attempt = requests.length;
        if (attempt === 1) await first;
        const data = attempt === 1 ? ['late'] : attempt === 2 ? ['personal'] : attempt === 3 ? [] : ['work', 'another'];
        await route.fulfill({json: {code: 200, msg: '', data}});
    });
    await page.goto('/home/aiModel');
    const add = page.getByRole('button', {name: '添加型号'});
    const dialog = page.getByRole('dialog');
    const options = () => dialog.locator('datalist option').evaluateAll(list => list.map(option => option.getAttribute('value')));
    await expect(add).toBeVisible({timeout: projectViewTimeout});
    expect(requests).toEqual([]);
    await add.click();
    await expect.poll(() => requests.length).toBe(1);
    await expect(dialog.getByRole('status')).toContainText('正在获取');
    await dialog.getByText('取消', {exact: true}).click();
    await page.getByRole('button', {name: /个人账号/}).click();
    await add.click();
    await expect.poll(options).toEqual(['personal']);
    finishFirst();
    await dialog.getByLabel('模型 ID').fill('custom');
    await dialog.getByLabel('显示名称').fill('自定义名称');
    await dialog.getByText('重新获取').click();
    await expect(dialog.getByRole('status')).toContainText('厂商未返回型号');
    expect(await options()).toEqual([]);
    await expect(dialog.getByLabel('模型 ID')).toHaveValue('custom');
    await expect(dialog.getByLabel('显示名称')).toHaveValue('自定义名称');
    await dialog.getByText('取消', {exact: true}).click();
    await page.getByRole('button', {name: /工作账号/}).click();
    await add.click();
    await expect.poll(options).toEqual(['work', 'another']);
    await expect(dialog.getByLabel('模型 ID')).toHaveAttribute('list', 'available-models');
    await dialog.screenshot({path: test.info().outputPath('available-models.png'), animations: 'disabled'});
    await dialog.getByLabel('模型 ID').fill('work');
    await expect(dialog.getByLabel('显示名称')).toHaveValue('工作模型');
    await dialog.getByText('高级参数').click();
    await expect(dialog.getByLabel('上下文窗口')).toHaveValue('64000');
    expect(requests).toEqual(['?id=1', '?id=2', '?id=2', '?id=1']);
});

test('型号列表等待慢响应，超时允许手动输入，重试后显示厂商认证错误', async ({page}) => {
    await page.clock.install();
    const row = {id: '8', name: '慢连接', provider: 'openai', enabled: 1, hasApiKey: true, variants: []};
    await page.route('**/api/aiModel/pageList', route => route.fulfill({json: {code: 200, msg: '', data: {records: [row], total: 1}}}));
    let requests = 0;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    let finishLate!: () => void;
    const late = new Promise<void>(resolve => { finishLate = resolve; });
    await page.route('**/api/aiModel/availableModels?id=8', async route => {
        const attempt = ++requests;
        if (attempt === 1) await pending;
        if (attempt === 2) await late;
        await route.fulfill({json: attempt === 1 ? {code: 200, msg: '', data: ['slow-model']}
            : {code: 502, msg: '厂商认证失败，请检查 API Key'}});
    });
    await page.goto('/home/aiModel');
    await page.getByRole('button', {name: '添加型号'}).click();
    const dialog = page.getByRole('dialog');
    const status = dialog.getByRole('status');
    await expect.poll(() => requests).toBe(1);
    await dialog.getByLabel('模型 ID').fill('manual');
    await page.clock.fastForward(15_000);
    await expect(status).toContainText('正在获取');
    release();
    await expect(dialog.locator('datalist option')).toHaveAttribute('value', 'slow-model');
    await expect(dialog.getByLabel('模型 ID')).toHaveValue('manual');
    await dialog.getByText('重新获取').click();
    await expect.poll(() => requests).toBe(2);
    await page.clock.fastForward(31_000);
    await expect(status).toContainText('获取型号列表超时，可手动输入模型 ID');
    finishLate();
    await dialog.getByText('重新获取').click();
    await expect(status).toContainText('厂商认证失败，请检查 API Key');
    await expect(dialog.getByLabel('模型 ID')).toHaveValue('manual');
});

test('厂商查询失败时可以手动添加，恢复后重新获取不改写已配置的型号', async ({page}) => {
    let row = {id: '9', name: '测试连接', provider: 'openai', enabled: 1, hasApiKey: true, variants: []};
    let offline = true;
    await page.route('**/api/aiModel/pageList', route => route.fulfill({json: {code: 200, msg: '', data: {records: [row], total: 1}}}));
    await page.route('**/api/aiModel/availableModels?id=9', route => route.fulfill({json: offline
        ? {code: 502, msg: '获取型号列表超时'} : {code: 200, msg: '', data: ['new-model']}}));
    await page.route('**/api/aiModel/update', route => {
        row = route.request().postDataJSON();
        return route.fulfill({json: {code: 200, msg: '', data: true}});
    });
    await page.goto('/home/aiModel');
    await page.getByRole('button', {name: '添加型号'}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('status')).toContainText('获取型号列表超时，可手动输入模型 ID');
    await expect(dialog.locator('datalist option')).toHaveCount(0);
    await dialog.screenshot({path: test.info().outputPath('manual-model.png'), animations: 'disabled'});
    await dialog.getByLabel('模型 ID').fill('manual');
    await dialog.getByLabel('显示名称').fill('手动配置');
    await dialog.getByRole('button', {name: '保存'}).click();
    await expect(page.getByRole('table')).toContainText('手动配置');
    await page.getByRole('table').locator('summary').click();
    await page.getByText('编辑型号', {exact: true}).click();
    await expect(dialog.getByRole('status')).toContainText('获取型号列表超时');
    offline = false;
    await dialog.getByText('重新获取').click();
    await expect(dialog.locator('datalist option')).toHaveAttribute('value', 'new-model');
    await expect(dialog.getByLabel('模型 ID')).toHaveValue('manual');
    await expect(dialog.getByLabel('显示名称')).toHaveValue('手动配置');
});

test('型号接口缺少型号字段时提示切换后端，保存失败或回读不符时保留表单', async ({page}) => {
    const row = {id:'5',name:'工作账号',provider:'deepseek',providerLabel:'DeepSeek',enabled:1,hasApiKey:true};
    let legacy = true;
    let attempts = 0;
    await page.route('**/api/aiModel/pageList', route => route.fulfill({json:{
        code:200, msg:'', data:{records:[legacy ? row : {...row,variants:[]}],total:1},
    }}));
    await page.route('**/api/aiModel/update', route => route.fulfill({json:{code:200,msg:'',data:++attempts > 1}}));
    await page.goto('/home/aiModel');
    await expect(page.getByRole('alert')).toContainText('当前后端不支持型号配置');
    await expect(page.getByRole('button',{name:'添加型号'})).toHaveCount(0);
    legacy = false;
    await page.reload();
    await page.getByRole('button',{name:'添加型号'}).click();
    const dialog = page.getByRole('dialog');
    const id = dialog.getByLabel('模型 ID');
    await id.fill('custom-id');
    await dialog.getByText('高级参数').click();
    await dialog.getByLabel('最大输出 Token').fill('32000');
    await dialog.getByText('高级参数').click();
    const save = dialog.getByRole('button',{name:'保存'});
    await save.click();
    await expect(dialog.getByLabel('最大输出 Token')).toBeVisible();
    expect(attempts).toBe(0);
    await dialog.getByLabel('最大输出 Token').fill('2048');
    await save.click();
    await expect(page.getByText('保存失败',{exact:true})).toBeVisible();
    await expect(id).toHaveValue('custom-id');
    await save.click();
    await expect(page.getByText('未读到保存的型号配置',{exact:false})).toBeVisible();
    await expect(id).toHaveValue('custom-id');
    await expect(dialog.getByLabel('最大输出 Token')).toHaveValue('2048');
});

test('Agent 工作台锁定单轮选区，隔离多会话并在版本冲突时保留草稿', async ({page}) => {
    const {layerConfigs, elemConfigs} = blueprintRuntimeProject.layerManager;
    const layer = layerConfigs['graph-target'];
    const config = elemConfigs['graph-target'];
    const dataJson = JSON.stringify({...editingProject, layerManager:{
        layerHeader:'a', layerTail:'b',
        layerConfigs:{a:{...layer,id:'a',next:'b'}, b:{...layer,id:'b',prev:'a',x:400,order:2}},
        elemConfigs:{a:{...config,base:{...config.base,id:'a'}}, b:{...config,base:{...config.base,id:'b'}}},
    }});
    await page.route('**/api/project/getProjectData/10', route => route.fulfill({json:{
        code:200, msg:'', data:{id:'10',name:'多轮审查',dataJson},
    }}));
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content [data-layer-transform]')).toHaveCount(2,{timeout:projectViewTimeout});
    const result = await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const application = await (await import(/* @vite-ignore */ entry)).startApplication();
        const canvas = application.get('editorCanvas');
        const tools = application.get('agentTools');
        const release = tools.register({name:'test_tool',description:'读取测试',permission:'read',executor:'frontend',
            parameters:{type:'object'},execute:()=>1});
        const found = !!tools.get('test_tool');
        release();
        const newSession = async () => {
            const session = await canvas.prepareAiEditing(canvas.readAiWorkspace().scope,new AbortController().signal);
            session.beginReview();
            return session;
        };
        const first = await newSession();
        const second = await newSession();
        const clean = await newSession();
        const edit = (session: any,id: string,color: string) => session.applyComponentStylePatch([
            {componentId:id,componentType:'BaseColorBlock',stylePatch:{style:{background:color}}},
        ]);
        const color = (session: any) => session.readCanvas().components.find((c:any)=>c.id==='a').config.style.background;
        const rejection = (operation:()=>unknown) => {
            try { operation(); return ''; } catch (error) { return (error as {code:string}).code; }
        };
        try {
            first.bindReview(0,['a'],true);
            const locked = rejection(()=>edit(first,'a','#111111'));
            first.bindReview(0,['a'],false);
            const outside = rejection(()=>edit(first,'b','#111111'));
            edit(first,'a','#FF0000');
            const oldVersion = rejection(()=>first.bindReview(0,['b'],false));
            first.bindReview(1,['b'],false);
            const b = first.readCanvas().components.find((c:any)=>c.id==='b');
            first.deleteComponents([{componentId:'b',componentType:b.type,layer:b.layer}]);
            const changes = first.readReview().changes.map((c:any)=>[c.id,c.kind]).sort();
            const original = color(second);
            second.bindReview(0,['a'],false);
            edit(second,'a','#00FF00');
            const applied = second.applyReview(1);
            first.beginReview();
            clean.beginReview();
            const stale = first.applyReview(2);
            const preserved = [first.readReview().conflicted,color(first),first.readCanvas().components.length];
            first.discardReview();
            return {found,withdrawn:!tools.get('test_tool'),locked,outside,oldVersion,changes,original,applied,
                stale,preserved,discarded:color(first),clean:color(clean),count:first.readCanvas().components.length};
        } finally { first.dispose(); second.dispose(); clean.dispose(); }
    });
    expect(result).toEqual({found:true,withdrawn:true,locked:'permission_denied',outside:'permission_denied',
        oldVersion:'draft_revision_conflict',changes:[['a','修改'],['b','删除']],original:'#009DFF33',applied:true,
        stale:false,preserved:[true,'#FF0000',1],discarded:'#00FF00',clean:'#00FF00',count:2});
});

test('Agent 工作台在视图挂载前也会同步所有内置数组图表的草稿数据', async ({page}) => {
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const result = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const app = await startApplication();
        const catalog = await app.get('designerCatalog').prepare();
        const canvas = app.get('editorCanvas');
        const session = await canvas.prepareAiEditing(canvas.readAiWorkspace().scope, new AbortController().signal);
        const percents = ['AntdGauge', 'AntdLiquid', 'AntdRingProgress'];
        const types = catalog.listComponents().map(({key}: {key: string}) => key)
            .filter((key: string) => (key.startsWith('Antd') && !percents.includes(key)) || key === 'LcBaseTable');
        const data = (value: unknown[]) => ({sourceType: 'static', staticData: {value}});
        try {
            session.beginReview();
            const draft = session.renderDraft({components: types.map((type: string, i: number) => ({
                id: type, type, x: i%6 * 138, y: Math.floor(i/6) * 94, width: 134, height: 90,
                config: {data: data([{label:type, value:i}])},
            }))});
            const ids = session.acceptDraft(draft.draftId).componentBindings;
            const read = () => session.readComponents(Object.values(ids), ['config']).components;
            const mismatch = (empty: boolean) => read().filter(({type, config}: any) =>
                !Array.isArray(config.style.data) || JSON.stringify(config.style.data) !== JSON.stringify(config.data.value)
                || (empty ? config.style.data.length !== 0 : config.style.data[0]?.label !== type)
            ).map(({type}: any) => type);
            const created = mismatch(false);
            const patch = await session.applyComponentPatch(types.map((type: string) => ({
                componentId: ids[type], componentType: type, dataPatch: data([]),
            })));
            return {count: read().length, created, failed: patch.failed, emptied: mismatch(true)};
        } finally { session.dispose(); }
    });
    expect(result).toEqual({count: 26, created: [], failed: [], emptied: []});
});

test('Agent 工作台的换乘站表格和百分比图表同步草稿、数据补丁、应用和撤销', async ({page}) => {
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const rows = [
        {rank:'01', name:'中央广场', line:'1/2/4 号线', vol:'12.8', change:'+8.2%', hour:'08:00–09:00'},
        {rank:'02', name:'滨江新城', line:'2/6 号线', vol:'10.6', change:'+6.4%', hour:'18:00–19:00'},
        {rank:'03', name:'城北站', line:'1/3 号线', vol:'9.7', change:'+3.1%', hour:'08:00–09:00'},
        {rank:'04', name:'科技园', line:'4/5 号线', vol:'8.2', change:'+9.5%', hour:'18:00–19:00'},
        {rank:'05', name:'东湖路', line:'3/8 号线', vol:'6.7', change:'−1.4%', hour:'07:00–08:00'},
    ];
    const review = await page.evaluateHandle(async rows => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const {createRoot} = await import('react-dom/client');
        const effects = '/src/plugins/editor-canvas/agent/';
        const {CanvasOperationJournal} = await import(/* @vite-ignore */ effects + 'CanvasOperationJournal.ts');
        const {runApplyComponentPatchTool} = await import(/* @vite-ignore */ effects + 'tools/ApplyComponentPatchTool.ts');
        const canvas = (await startApplication()).get('editorCanvas');
        const session = await canvas.prepareAiEditing(canvas.readAiWorkspace().scope, new AbortController().signal);
        const host = document.body.appendChild(document.createElement('div'));
        host.id = 'review-fixture';
        const root = createRoot(host);
        const journal = new CanvasOperationJournal();
        const types = ['LcBaseTable', 'AntdGauge', 'AntdLiquid', 'AntdRingProgress'];
        const labels = ['排名', '换乘站', '换乘线路', '换乘量（万人次）', '较昨日', '最忙时段'];
        const columns = Object.keys(rows[0]).map((key, i) => ({key, label: labels[i]}));
        const staticData = (value: unknown) => ({sourceType: 'static', staticData: {value}});
        const initial = [rows, 0, 0.31, 0.86];
        session.beginReview();
        const draft = session.renderDraft({components: types.map((type, i) => ({
            id: type, type, x: i ? (i-1)*270 : 0, y: i ? 240 : 0, width: i ? 260 : 820, height: 230,
            config: {data: staticData(initial[i]), ...(i ? {} : {style: {columns, body: {pageSize: 5, enableCarousel: false}}})},
        }))});
        const bindings = session.acceptDraft(draft.draftId).componentBindings;
        const ids = types.map(t => bindings[t]);
        const configs = () => session.readComponents(ids, ['config']).components.map((c: any) => c.config);
        const render = () => root.render(session.readReview().render(false));
        render();
        return {
            read: () => configs().map((c: any, i: number) => [c.data.value, i ? c.style.percent : c.style.data]),
            displayedPercents: () => ids.slice(1).map(id =>
                window.DATAVISOOL_ENV.currentManager.layerManager.controllers[id]?.getConfig()?.style?.percent),
            apply: () => session.applyReview(session.readReview().revision),
            undo: () => session.undoReview(),
            async patch(values: unknown[]) {
                const current = configs();
                const result = await runApplyComponentPatchTool({
                    patches: types.map((componentType,i) => ({componentType, componentId: ids[i], dataPatch: staticData(values[i])})),
                    expectedSnapshots: types.map((componentType,i) => ({componentType, componentId: ids[i], data: current[i].data})),
                }, session, journal);
                render();
                return result.failed;
            },
            dispose() { root.unmount(); host.remove(); session.dispose(); },
        };
    }, rows);
    const draftCells = page.locator('#review-fixture .base-table-tr td');
    const canvasCells = page.locator('#designer-ds-content .base-table-tr td');
    const initial = [rows, 0, 0.31, 0.86].map(v => [v, v]);
    const updated = [[{...rows[0], name:'中心站'}], 0.18, 0, 0];
    const originalCells = rows.flatMap(row => Object.values(row));
    const updatedCells = Object.values({...rows[0], name:'中心站'});
    try {
        expect(await review.evaluate(r => r.read())).toEqual(initial);
        await expect(draftCells).toHaveText(originalCells);
        await expect(canvasCells).toHaveCount(0);
        expect(await review.evaluate(r => r.apply())).toBe(true);
        await expect(canvasCells).toHaveText(originalCells);
        await expect.poll(() => review.evaluate(r => r.displayedPercents())).toEqual([0, 0.31, 0.86]);
        expect(await review.evaluate((r, values) => r.patch(values), updated)).toEqual([]);
        expect(await review.evaluate(r => r.read())).toEqual(updated.map(v => [v, v]));
        await expect(draftCells).toHaveText(updatedCells);
        await expect(canvasCells).toHaveText(originalCells);
        expect(await review.evaluate(r => r.apply())).toBe(true);
        await expect(canvasCells).toHaveText(updatedCells);
        await expect.poll(() => review.evaluate(r => r.displayedPercents())).toEqual([0.18, 0, 0]);
        expect(await review.evaluate(r => r.undo())).toBe(true);
        expect(await review.evaluate(r => r.read())).toEqual(initial);
        await expect(canvasCells).toHaveText(originalCells);
        await expect.poll(() => review.evaluate(r => r.displayedPercents())).toEqual([0, 0.31, 0.86]);
    } finally {
        await review.evaluate(r => r.dispose());
        await review.dispose();
    }
});

test('Agent 工作台能逐个或批量清空画布，仍拒绝过期的图层快照', async ({page}) => {
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: projectViewTimeout});
    const result = await page.evaluate(async () => {
        const {startApplication} = await import(/* @vite-ignore */ '/src/bootstrap/startApplication.ts');
        const effects = '/src/plugins/editor-canvas/agent/';
        const {CanvasOperationJournal} = await import(/* @vite-ignore */ effects + 'CanvasOperationJournal.ts');
        const {runGetComponentSnapshotsTool} = await import(/* @vite-ignore */ effects + 'tools/GetComponentSnapshotsTool.ts');
        const {runApplyComponentPatchTool} = await import(/* @vite-ignore */ effects + 'tools/ApplyComponentPatchTool.ts');
        const {runDeleteCanvasComponentsTool} = await import(/* @vite-ignore */ effects + 'tools/DeleteCanvasComponentsTool.ts');
        const canvas = (await startApplication()).get('editorCanvas');
        const session = await canvas.prepareAiEditing(canvas.readAiWorkspace().scope, new AbortController().signal);
        const journal = new CanvasOperationJournal();
        const read = (...componentIds: string[]) => {
            const {components}: {components: {id: string; type: string; layer: unknown}[]} =
                runGetComponentSnapshotsTool({componentIds, fields: ['layer']}, session);
            return components.map(({id, type, layer}) => ({componentId: id, componentType: type, layer}));
        };
        const remove = (expectedSnapshots: ReturnType<typeof read>) => runDeleteCanvasComponentsTool({
            targets: expectedSnapshots.map(({componentId, componentType}) => ({componentId, componentType})),
            expectedSnapshots,
        }, session, journal);
        try {
            session.beginReview();
            const components = [
                {id: 'background', type: 'BaseColorBlock'}, {id: 'title', type: 'BaseText'},
                {id: 'description', type: 'BaseText'}, {id: 'chart', type: 'AntdBaseColumn'},
            ].map((item, i) => ({...item, name: item.id, x: i * 200, y: 30, width: 180, height: 150}));
            const draft = session.renderDraft({components});
            const {background, title, description, chart} = session.acceptDraft(draft.draftId).componentBindings;
            if (!session.applyReview(session.readReview().revision)) throw new Error('测试画布初始化失败');

            const oldBackground = read(background);
            const titleResult = await remove(read(title));
            const descriptionResult = await remove(read(description));
            const stale = [...oldBackground, ...read(chart)];
            const rejected = await remove(stale);
            const guarded = session.deleteComponents(stale);
            const chartBefore = read(chart);
            const moved = await runApplyComponentPatchTool({
                patches: [{componentId: chart, componentType: 'AntdBaseColumn', layerPatch: {x: 560}}],
                expectedSnapshots: chartBefore,
            }, session, journal);
            const movedConflict = await remove(chartBefore);
            const backgroundResult = await remove(read(background));
            const chartResult = await remove(read(chart));
            const review = session.readReview();
            const applied = session.applyReview(review.revision);
            const remaining = session.readCanvas().components.length;
            const undone = session.undoReview();
            const restored = session.readCanvas().components.length;
            const batch = await remove(read(background, title, description, chart));
            return {
                deletions: [titleResult, descriptionResult, backgroundResult, chartResult].map(r => r.deletedComponentIds.length),
                rejected: rejected.failed, guarded: guarded.failed, moved: moved.failed, movedConflict: movedConflict.failed,
                original: review.original.components.length, draft: review.canvas.components.length,
                applied, remaining, undone, restored,
                batchDeleted: batch.deletedComponentIds.length, batchRemaining: session.readCanvas().components.length,
            };
        } finally { session.dispose(); }
    });
    expect(result.deletions).toEqual([1, 1, 1, 1]);
    expect(result.rejected).toMatchObject([{code: 'component_revision_conflict', fieldPath: 'layer.prev'}]);
    expect(result.guarded).toMatchObject([{code: 'component_revision_conflict', fieldPath: 'layer.prev'}]);
    expect(result.moved).toEqual([]);
    expect(result.movedConflict).toMatchObject([{code: 'component_revision_conflict', fieldPath: 'layer.x'}]);
    expect(result).toMatchObject({original: 4, draft: 0, applied: true, remaining: 0, undone: true, restored: 4});
    expect(result).toMatchObject({batchDeleted: 4, batchRemaining: 0});
});

test('Agent 工作台搜索早期对话、合并工具回执，并在切换会话后显示对应的上下文和记忆', async ({page}) => {
    const threads = Array.from({length:35}, (_,i) => ({projectId:'10',threadId:'t'+i,
        title:i===34?'早期销售分析':'会话 '+i,status:'active',updatedAt:Date.now()-i*86400000}));
    let saved:any;
    let branch:any;
    await page.route('**/api/ai*/**', route => {
        const path = new URL(route.request().url()).pathname;
        const body = route.request().postDataJSON() ?? {};
        let data:unknown = [];
        if (path.endsWith('/thread/list')) data = threads;
        if (path.endsWith('/thread/fork')) {
            branch = body;
            const copy = {...threads[34],title:'销售分析分支',threadId:'branch'};
            threads.unshift(copy);
            data = copy;
        }
        if (path.endsWith('/turn/list') && body.threadId==='t34') data = [{...body,turnId:'turn34',inputText:'分析画布',
            status:'completed',createdAt:123,usage:{activeContextTokens:321,contextCapacityTokens:1000,totalTokens:500,compactionCount:2}}];
        if (path.endsWith('/item/list') && body.turnId==='turn34') {
            const item = (type:string,content:unknown,sequence:number) => ({type,content,turnId:'turn34',threadId:'t34',
                itemId:'i'+sequence,createdAt:sequence*1000,sequence});
            data = [item('user_message',{text:'分析画布'},1),item('tool_call',{name:'inspect_current_page',requestId:'c',arguments:'{}'},2),
                item('tool_result',{name:'inspect_current_page',requestId:'c',result:{width:840}},3),
                item('user_message',{text:'补充分析趋势',steer:true},4),item('assistant_message',{text:'已检查趋势图。'},5)];
        }
        if (path.endsWith('/memory/read')) data = {projectId:'10',user:'简洁回答',project:'分析趋势'};
        if (path.endsWith('/memory/save')) { saved = body; data = body; }
        return route.fulfill({json:{code:200,msg:'',data}});
    });
    await page.goto('/designer?id=10');
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:projectViewTimeout});
    await page.getByRole('button',{name:'Agent 工作台',exact:true}).click();
    const workbench = page.locator('.agent-workbench');
    await workbench.getByPlaceholder('搜索会话').fill('早期销售分析');
    await workbench.getByRole('button',{name:'早期销售分析',exact:true}).click();
    const conversation = workbench.locator('.aw-messages');
    await expect(conversation).toContainText('补充分析趋势');
    await expect(conversation.locator('summary')).toHaveText('读取当前页面 · 1.0 秒');
    await expect(conversation.locator('details')).not.toHaveAttribute('open');
    await conversation.locator('summary').click();
    await expect(conversation.locator('pre')).toContainText('840');
    const contextButton = workbench.getByRole('button',{name:'上下文 32%',exact:true});
    await contextButton.click();
    const contextPopup = workbench.locator('.aw-popup');
    await expect(contextPopup).toContainText(/当前占用 321 \/ 1,?000 Token/);
    await expect(contextPopup).toContainText('已压缩 2 次');
    await expect(contextPopup).not.toContainText(/本轮累计|500 Token/);
    await expect(contextPopup.getByRole('button',{name:'手动压缩上下文'})).toBeVisible();
    await contextButton.click();
    await conversation.getByRole('button',{name:'从此处分叉'}).click();
    await expect(workbench.locator('main > header')).toContainText('销售分析分支');
    expect(branch).toEqual({projectId:'10',itemId:'i5'});
    await expect(workbench.locator('.aw-context')).not.toHaveText('32%');
    await workbench.getByRole('button',{name:'记忆管理'}).click();
    const memory = workbench.getByRole('dialog');
    await expect(memory.locator('textarea').first()).toHaveValue('简洁回答');
    await memory.locator('textarea').last().fill('');
    await memory.getByRole('button',{name:'保存记忆'}).click();
    await expect.poll(()=>saved).toEqual({projectId:'10',user:'简洁回答',project:''});
    await workbench.getByTitle('收起会话').click();
    await page.setViewportSize({width:390,height:850});
    await expect(workbench.locator('main')).toBeInViewport({ratio:0.98});
    await workbench.getByRole('button',{name:'画布审查',exact:true}).click();
    await expect(workbench.getByRole('button',{name:'保存项目',exact:true})).toBeInViewport({ratio:0.98});
    await workbench.getByRole('button',{name:'收起画布审查'}).click();
    await expect(workbench.getByRole('button',{name:'发送',exact:true})).toBeInViewport({ratio:0.98});
});
