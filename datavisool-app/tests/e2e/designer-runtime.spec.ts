/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page, type WebSocketRoute} from '@playwright/test';
import type {DataConfigType} from '@datavisool/sdk/types';
import type {Map as MapLibreMap} from 'maplibre-gl';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';
import {communicationBlueprint, connectionButton} from './fixtures/transport-blueprint';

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
    await expect(dock.getByRole('button')).toHaveText([...panels.map(([label]) => label), 'AI驱动']);
    const content = page.locator('.designer-left-panel');
    for (const [label, heading] of panels) {
        await dock.getByRole('button', {name: label, exact: true}).click();
        await expect(content.getByRole('heading', {name: heading, exact: true})).toBeVisible();
    }
    const assistant = dock.getByRole('button', {name: 'AI驱动', exact: true});
    const prompt = page.locator('.ai-driven-card').getByPlaceholder('请输入需求');
    await assistant.click();
    await expect(assistant).toHaveAttribute('aria-expanded', 'true');
    await expect(content).toHaveCount(0);
    await prompt.fill('切换面板后保留输入');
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
    await expect(groups).toHaveCount(2);

    const unregister = await page.evaluateHandle(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        const editorLayout = (await startApplication()).get('editorLayout');
        const panel = {group: 'tools', icon: null, Panel: () => '工具面板'};
        const removeAfter = editorLayout.registerDockPanel({...panel, id: 'after', label: '后置工具', order: 80});
        const removeBefore = editorLayout.registerDockPanel({...panel, id: 'before', label: '前置工具', order: 5});
        return () => { removeBefore(); removeAfter(); };
    });
    await expect(groups.first().getByRole('button')).toHaveText(['前置工具', 'AI驱动', '后置工具']);
    const assistant = groups.first().getByRole('button', {name: 'AI驱动', exact: true});
    await assistant.click();
    await expect(page.locator('.ai-driven-card')).toBeVisible();
    await page.evaluate(async () => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        await (await startApplication()).stopPlugin('editor-ai');
    });
    await expect(page.locator('.ai-driven-card')).toHaveCount(0);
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
