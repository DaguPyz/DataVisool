/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Locator, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import type {Map as MapLibreMap} from 'maplibre-gl';
import type {LayerFilterGroupConfig} from '@datavisool/sdk/types';
import {editor, layers, open, openComponentInspector, publishProject, releaseUrl, renderedLayer, save, setup} from './editor-dock/support';
import {animatedModelArchive, coloredFbx, coloredObj, skinnedGltf} from './fixtures/colored-models';
import {measureRedMesh, mapLibreStyleUrl, routeLocalComponentAssets} from './fixtures/component-assets';
import {glb, gltf, gltfWithNormals} from './fixtures/triangle-model';
import {compileLayerFilter} from '../../src/plugins/components/maplibre-gis/layer/layerFilterCompiler';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

setup();
test.use({actionTimeout: 12_000});

async function addSpatialComponent(page: Page, type: 'AMap' | 'MapLibreGis' | 'ThreeModel') {
    const existing = new Set((await layers(page)).map(layer => layer.id));
    const item = page.locator(`.dl-component-list .list-item[data-type="${type}"]`);
    if (!await item.isVisible()) await open(page, '组件库');
    await item.dblclick();
    const added = async () => (await layers(page)).filter(layer => !existing.has(layer.id));
    await expect.poll(added).toMatchObject([{type}]);
    return (await added())[0].id;
}

function mapField(panel: Locator, label: string) {
    return panel.locator('.mlgis-field').filter({has: panel.page().getByText(label, {exact: true})});
}

async function readSpatialProject(page: Page, project: Awaited<ReturnType<typeof editor>>) {
    const response = await page.request.get(`/api/project/getProjectData/${project.id}`, {headers: project.headers});
    const result = await response.json();
    expect(result.code).toBe(200);
    return JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(result.data.dataJson));
}

async function setStoredStyle(page: Page, project: Awaited<ReturnType<typeof editor>>, component: string, patch: object) {
    const snapshot = await readSpatialProject(page, project);
    const config = snapshot.layerManager.elemConfigs[component];
    config.style = {...config.style, ...patch};
    const updated = await page.request.post('/api/project/update', {
        headers: project.headers,
        data: {id: project.id, dataJson: JSON.stringify(snapshot)},
    });
    expect(await updated.json()).toMatchObject({code: 200, data: true});
}

const checkpoints = {
    type: 'FeatureCollection',
    features: [
        {type: 'Feature', properties: {name: '校验点甲', verified: true, priority: 0}, geometry: {type: 'Point', coordinates: [120.244674, 30.199146]}},
        {type: 'Feature', properties: {name: '校验点乙', priority: 1}, geometry: {type: 'Point', coordinates: [120.264674, 30.219146]}},
        {type: 'Feature', properties: {name: '校验点丙', verified: false, priority: 2}, geometry: {type: 'Point', coordinates: [120.284674, 30.239146]}},
    ],
};

function renderedMapFeatures(page: Page, component: string, layer: string) {
    return page.evaluate(({component, layer}) => {
        const controller = window.DATAVISOOL_ENV?.currentManager?.layerManager.controllers[component];
        const map = (controller as {getMap?: () => MapLibreMap | null})?.getMap?.();
        if (!map?.isStyleLoaded() || !map.getLayer(layer)) return null;
        return [...new Set(map.queryRenderedFeatures({layers: [layer]}).map(feature => feature.properties.name))].sort();
    }, {component, layer});
}

function mapSettings(page: Page, component: string, region?: [number, number, number, number]) {
    return page.evaluate(({component, region}) => {
        const controller = window.DATAVISOOL_ENV?.currentManager?.layerManager.controllers[component];
        const map = (controller as {getMap?: () => MapLibreMap | null})?.getMap?.();
        if (!map?.isStyleLoaded()) return null;
        const center = map.getCenter();
        const bounds = map.getBounds();
        return {
            center: [center.lng, center.lat],
            zoom: map.getZoom(),
            minZoom: map.getMinZoom(),
            maxZoom: map.getMaxZoom(),
            pitch: map.getPitch(),
            projection: map.getProjection().type,
            terrain: map.getTerrain(),
            elevation: map.queryTerrainElevation(center),
            skyColor: map.getSky()?.['sky-color'],
            lightIntensity: map.getLight().intensity,
            doubleClickZoom: map.doubleClickZoom.isEnabled(),
            scrollZoom: map.scrollZoom.isEnabled(),
            regionVisible: region ? bounds.contains([region[0], region[1]]) && bounds.contains([region[2], region[3]]) : null,
        };
    }, {component, region});
}

test('MapLibre 拒绝损坏的 GeoJSON，修正后可保存并关闭数据源抽屉', async ({page, context, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'MapLibreGis');
    await editor(page);
    const component = await addSpatialComponent(page, 'MapLibreGis');
    const sourcePanel = await openComponentInspector(page, component, '数据源');
    await sourcePanel.getByRole('button', {name: '新增数据源', exact: true}).click();
    await sourcePanel.locator('.mlgis-source-item').getByTitle('编辑', {exact: true}).click();
    const sourceDrawer = page.locator('.mlgis-source-drawer');
    await mapField(sourceDrawer, '名称').getByRole('textbox').fill('巡检点');
    await mapField(sourceDrawer, '数据模式').getByRole('combobox').click();
    await page.getByRole('option', {name: '内联 JSON', exact: true}).click();
    const json = mapField(sourceDrawer, 'GeoJSON（JSON）').locator('.CodeMirror');
    const setGeoJson = async (text: string) => {
        await json.click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.insertText(text);
        await mapField(sourceDrawer, '名称').getByRole('textbox').focus();
    };
    const commitSource = sourceDrawer.getByRole('button', {name: '保存', exact: true});
    await setGeoJson('{"type":');
    await commitSource.click();
    await expect(page.getByText('GeoJSON JSON 格式错误', {exact: true})).toBeVisible();
    await expect(sourceDrawer).toBeVisible();
    await setGeoJson(JSON.stringify(checkpoints));
    await expect(json.locator('.CodeMirror-code')).toContainText('校验点乙');
    await commitSource.click();
    await expect(sourceDrawer).not.toBeVisible();
    await expect(sourcePanel.getByText('巡检点', {exact: true})).toBeVisible();
});

test('MapLibre 加载已有数据源，重开和发布后保持属性比较、存在性及组合筛选', async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'MapLibreGis');
    const project = await editor(page);
    const component = await addSpatialComponent(page, 'MapLibreGis');
    await save(page);

    const source = {id: 'checkpoints', name: '巡检点', sourceType: 'geojson', dataMode: 'inline', dataJson: checkpoints};
    const exists = {id: 'verified', kind: 'exists', key: 'verified', exists: true} as const;
    const compare = {id: 'priority', kind: 'compare', key: 'priority', op: 'eq', valueType: 'number', value: 0} as const;
    const firstTwoPriorities = [compare, {...compare, id: 'priority-one', value: 1}];
    const missingOrZero = {op: 'any', items: [{...exists, exists: false}, compare]} satisfies LayerFilterGroupConfig;
    expect(compileLayerFilter(missingOrZero)).toEqual(['any', ['!', ['has', 'verified']], ['==', ['get', 'priority'], 0]]);
    const checks: Array<{id: string; filterConfig?: LayerFilterGroupConfig; filter?: unknown[]; points: string[]}> = [
        {id: 'unfiltered', points: ['校验点甲', '校验点乙', '校验点丙']},
        {id: 'exists', filterConfig: {op: 'all', items: [exists]}, points: ['校验点甲', '校验点丙']},
        {id: 'all', filterConfig: {op: 'all', items: [exists, compare]}, points: ['校验点甲']},
        {id: 'any', filterConfig: {op: 'any', items: firstTwoPriorities}, points: ['校验点甲', '校验点乙']},
        {id: 'none', filterConfig: {op: 'none', items: firstTwoPriorities}, points: ['校验点丙']},
        {id: 'missing-or-zero', filterConfig: missingOrZero, filter: ['any', ['!has', 'verified'], ['==', ['get', 'priority'], 0]],
            points: ['校验点甲', '校验点乙']},
        {id: 'raw-expression', filterConfig: {op: 'all', items: [compare]}, filter: ['==', ['get', 'priority'], 2],
            points: ['校验点丙']},
    ];
    await setStoredStyle(page, project, component, {
        sources: [source],
        layers: checks.map(({id, filterConfig, filter}) => ({
            id, name: id, type: 'circle', sourceRef: source.id, filterConfig, filter: filter ?? compileLayerFilter(filterConfig),
        })),
    });
    const check = expect.configure({soft: true});
    await page.reload();
    await expect.poll(() => renderedMapFeatures(page, component, 'unfiltered'), {timeout: 15_000}).not.toBeNull();
    for (const {id, points} of checks) {
        await check.poll(() => renderedMapFeatures(page, component, id), {timeout: 6000, message: `重开项目 ${id}`})
            .toEqual([...points].sort());
    }

    const published = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'MapLibreGis');
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(published));
        await expect(renderedLayer(visitor, '.datavisool-project-release', component).locator('.maplibregl-canvas')).toBeVisible();
        await expect.poll(() => renderedMapFeatures(visitor, component, 'unfiltered'), {timeout: 15_000}).not.toBeNull();
        for (const {id, points} of checks) {
            await check.poll(() => renderedMapFeatures(visitor, component, id), {timeout: 6000, message: `发布页 ${id}`})
                .toEqual([...points].sort());
        }
    } finally {
        await anonymous.close();
    }
});

test('MapLibre 编辑时可关闭动态 GeoJSON，发布页从请求失败恢复且退出时停止轮询', async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'MapLibreGis');
    const project = await editor(page);
    const component = await addSpatialComponent(page, 'MapLibreGis');
    const sourcePath = '/__fixture/spatial-checkpoints.geojson';
    const layer = 'live-checkpoints';
    const matchesSource = (request: {url: () => string}) => new URL(request.url()).pathname === sourcePath;
    await context.route(`**${sourcePath}`, route => route.fulfill({json: checkpoints}));
    await save(page);
    await setStoredStyle(page, project, component, {
        base: {styleUrl: mapLibreStyleUrl, previewDataInEditor: false},
        sources: [{
            id: 'live-source', name: '实时巡检点', sourceType: 'geojson', dataMode: 'dataConfig',
            dataConfig: {sourceType: 'api', apiData: {url: sourcePath, method: 'get', autoFlush: true, frequency: 5}},
        }],
        layers: [{id: layer, name: '实时巡检图层', type: 'circle', sourceRef: 'live-source'}],
    });
    await Promise.all([
        expect(page.waitForRequest(matchesSource, {timeout: 6000})).rejects.toThrow(/Timeout/),
        page.reload(),
    ]);
    await expect.poll(() => renderedMapFeatures(page, component, layer), {timeout: 15_000}).toEqual([]);

    const published = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'MapLibreGis');
        let availability: 'initial' | 'offline' | 'recovered' = 'initial';
        await anonymous.route(`**${sourcePath}`, route => {
            if (availability === 'offline') return route.fulfill({status: 503, json: {message: '暂不可用'}});
            const point = checkpoints.features[availability === 'initial' ? 0 : 1];
            return route.fulfill({json: {...checkpoints, features: [point]}});
        });
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(published));
        const error = renderedLayer(visitor, '.datavisool-project-release', component).getByText('数据加载失败...');
        await expect.poll(() => renderedMapFeatures(visitor, component, layer), {timeout: 15_000}).toEqual(['校验点甲']);
        availability = 'offline';
        await expect(error).toBeVisible({timeout: 12_000});
        availability = 'recovered';
        await expect.poll(() => renderedMapFeatures(visitor, component, layer), {timeout: 12_000}).toEqual(['校验点乙']);
        await expect(error).toHaveCount(0);
        await visitor.goto('/login');
        await expect(visitor.waitForRequest(matchesSource, {timeout: 6000})).rejects.toThrow(/Timeout/);
    } finally {
        await anonymous.close();
    }
});

test('MapLibre 地球投影、地形倍率、天空和光照在重开、预览和发布中生效', async ({page, context, browser, baseURL}) => {
    const heightPath = '/__fixture/plateau-height';
    const tile = fileURLToPath(new URL('./fixtures/terrarium-120m.png', import.meta.url));
    const arrange = async (target: typeof context) => {
        await routeLocalComponentAssets(target, baseURL!, 'MapLibreGis');
        await target.route(`**${heightPath}/**`, route => route.fulfill({path: tile, contentType: 'image/png'}));
    };
    await arrange(context);
    const project = await editor(page);
    const component = await addSpatialComponent(page, 'MapLibreGis');
    await save(page);
    await setStoredStyle(page, project, component, {
        camera: {mode: 'center', center: [120.244674, 30.199146], zoom: 8, pitch: 35, bearing: 15},
        sources: [{
            id: 'height-tiles', name: '高程瓦片', sourceType: 'raster-dem', tileSize: 256, encoding: 'terrarium',
            tiles: [`${baseURL}${heightPath}/{z}/{x}/{y}.png`],
        }],
        terrain: {enabled: true, source: 'height-tiles', exaggeration: 2.5},
        projection: {mode: 'static', type: 'globe'},
        sky: {enabled: true, mode: 'override', skyColor: '#3478ac'},
        light: {enabled: true, intensity: 0.75},
    });

    const checkTerrain = async (target: Page) => {
        await expect.poll(() => mapSettings(target, component), {timeout: 18_000}).toMatchObject({
            projection: 'globe', terrain: {source: 'height-tiles', exaggeration: 2.5},
            elevation: 300, skyColor: '#3478ac', lightIntensity: 0.75,
        });
    };
    await page.reload();
    await checkTerrain(page);
    const popup = page.waitForEvent('popup');
    await open(page, '预览项目');
    const preview = await popup;
    try {
        await checkTerrain(preview);
    } finally {
        await preview.close();
    }

    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await arrange(anonymous);
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        await checkTerrain(visitor);
    } finally {
        await anonymous.close();
    }
});

test('MapLibre 保存的视角约束与手势开关在匿名发布页实际控制缩放', async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'MapLibreGis');
    const project = await editor(page);
    const component = await addSpatialComponent(page, 'MapLibreGis');
    await save(page);
    await setStoredStyle(page, project, component, {
        camera: {mode: 'center', center: [121.476, 31.229], zoom: 7, pitch: 30, constraints: {minZoom: 6, maxZoom: 8}},
        interaction: {enabled: true, handlers: {doubleClickZoom: true, scrollZoom: false}},
    });
    await page.reload();
    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'MapLibreGis');
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        await expect.poll(() => mapSettings(visitor, component), {timeout: 15_000}).toMatchObject({
            center: [expect.closeTo(121.476, 5), expect.closeTo(31.229, 5)], pitch: 30,
            zoom: 7, minZoom: 6, maxZoom: 8, doubleClickZoom: true, scrollZoom: false,
        });
        const canvas = renderedLayer(visitor, '.datavisool-project-release', component).locator('.maplibregl-canvas');
        await canvas.hover();
        await visitor.mouse.wheel(0, 650);
        await expect.poll(async () => (await mapSettings(visitor, component))?.zoom).toBe(7);
        await canvas.dblclick();
        await expect.poll(async () => (await mapSettings(visitor, component))?.zoom).toBeCloseTo(8, 4);
        await canvas.dblclick();
        await expect.poll(async () => (await mapSettings(visitor, component))?.zoom).toBeCloseTo(8, 4);
    } finally {
        await anonymous.close();
    }
});

test('MapLibre 按已保存的区域边界定位，重开与发布都显示目标区域', async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'MapLibreGis');
    const project = await editor(page);
    const component = await addSpatialComponent(page, 'MapLibreGis');
    await save(page);
    const region: [number, number, number, number] = [121.45, 31.18, 121.55, 31.26];
    await setStoredStyle(page, project, component, {
        camera: {mode: 'bounds', bounds: region, center: [0, 0], zoom: 1, fitBoundsOptions: {padding: 20, maxZoom: 12}},
    });
    const check = expect.configure({soft: true});
    const checkRegion = async (target: Page, stage: string) => {
        await expect.poll(() => mapSettings(target, component), {timeout: 15_000}).not.toBeNull();
        await check.poll(() => mapSettings(target, component, region), {message: stage, timeout: 6000})
            .toMatchObject({
                center: [expect.closeTo(121.5, 1), expect.closeTo(31.22, 1)],
                regionVisible: true, zoom: expect.any(Number),
            });
        const viewport = (await mapSettings(target, component, region))!;
        expect.soft(viewport.zoom, stage).toBeGreaterThan(6);
        expect.soft(viewport.zoom, stage).toBeLessThanOrEqual(12);
    };
    await page.reload();
    await checkRegion(page, '重开后地图应定位到保存的区域');
    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'MapLibreGis');
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        await checkRegion(visitor, '匿名发布页应定位到保存的区域');
    } finally {
        await anonymous.close();
    }
});

test('MapLibre 默认 Carto 底图在编辑器和匿名发布页实际请求并绘制矢量瓦片', async ({page, context, browser, baseURL}) => {
    test.skip(process.env.DATAVISOOL_E2E_LIVE_MAPS !== '1', '需要连接默认公开地图服务');
    test.setTimeout(120_000);
    const origin = new URL(baseURL!).origin;
    const providers = new Set(['basemaps.cartocdn.com', 'tiles.basemaps.cartocdn.com']);
    const allowBasemap = async (target: typeof context) => {
        await target.route(url => url.origin !== origin && !(url.protocol === 'https:' && providers.has(url.hostname)),
            route => route.abort());
    };
    const loadBasemap = async (target: Page) => {
        const [style, tile] = await Promise.all([
            target.waitForResponse(response => response.url() === mapLibreStyleUrl && response.ok(), {timeout: 25_000}),
            target.waitForResponse(response => {
                const url = new URL(response.url());
                return providers.has(url.hostname) && /\.(mvt|pbf)$/.test(url.pathname)
                    && !url.pathname.includes('/fonts/') && response.ok();
            }, {timeout: 35_000}),
        ]);
        expect((await style.json()).version).toBe(8);
        expect((await tile.body()).byteLength).toBeGreaterThan(0);
    };
    const checkDrawnFeatures = async (target: Page, component: string) => {
        await expect.poll(() => target.evaluate(id => {
            const controller = window.DATAVISOOL_ENV?.currentManager?.layerManager.controllers[id];
            const map = (controller as {getMap?: () => MapLibreMap | null})?.getMap?.();
            if (!map?.loaded()) return false;
            const sources = map.getStyle().sources;
            return map.queryRenderedFeatures().some(feature => sources[feature.source]?.type === 'vector');
        }, component), {timeout: 25_000}).toBe(true);
    };

    await allowBasemap(context);
    await editor(page);
    const [component] = await Promise.all([addSpatialComponent(page, 'MapLibreGis'), loadBasemap(page)]);
    await checkDrawnFeatures(page, component);
    await save(page);
    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await allowBasemap(anonymous);
        const visitor = await anonymous.newPage();
        await Promise.all([loadBasemap(visitor), visitor.goto(releaseUrl(release))]);
        await checkDrawnFeatures(visitor, component);
    } finally {
        await anonymous.close();
    }
});

test('高德自定义地图刷新时才应用草稿，脚本修正后可重开和匿名发布', async ({page, context, browser, baseURL}) => {
    const arrange = async (target: typeof context) => {
        await routeLocalComponentAssets(target, baseURL!);
        await target.addInitScript(() => {
            Reflect.set(window, 'AMap', {});
            Reflect.set(window, 'amapDestroyedLabels', []);
        });
    };
    const script = (label: string) => `(container) => {
        const marker = document.createElement('div');
        marker.textContent = ${JSON.stringify(label)};
        container.append(marker);
        return {destroy() { marker.remove(); globalThis.amapDestroyedLabels.push(marker.textContent); }};
    }`;
    const oldLabel = '现场地图版本一';
    const newLabel = '现场地图版本二';
    await arrange(context);
    const project = await editor(page);
    const component = await addSpatialComponent(page, 'AMap');
    await save(page);
    await setStoredStyle(page, project, component, {key: 'fixture', securityJsCode: 'fixture', customCode: script(oldLabel)});

    await page.reload();
    await page.clock.install();
    const map = renderedLayer(page, '#designer-ds-content', component).locator('.a-map');
    await expect(map.getByText(oldLabel, {exact: true})).toBeVisible();
    const inspector = await openComponentInspector(page, component, '样式');
    await expandSetting(inspector, '自定义地图');
    const draft = inspector.locator('.CodeMirror');
    const refresh = inspector.getByRole('button', {name: '刷新地图', exact: true});
    const editScript = async (code: string, text: string) => {
        await draft.click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.insertText(code);
        await expect(draft.locator('.CodeMirror-code')).toContainText(text);
    };
    await editScript(script(newLabel), newLabel);
    await expect(map.getByText(newLabel, {exact: true})).toHaveCount(0);
    await expect(map.getByText(oldLabel, {exact: true})).toBeVisible();
    await save(page);
    const original = await readSpatialProject(page, project);
    expect(original.layerManager.elemConfigs[component].style.customCode).toBe(script(oldLabel));
    await page.clock.fastForward(5000);

    await editScript('42', '42');
    await refresh.click();
    await expect(page.getByText('自定义代码错误,请检查', {exact: true})).toBeVisible();
    await expect(map.getByText(oldLabel, {exact: true})).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, 'amapDestroyedLabels'))).toContain(oldLabel);
    await editScript(script(newLabel), newLabel);
    await refresh.click();
    await expect(map.getByText(newLabel, {exact: true})).toBeVisible();
    await save(page);
    await page.reload();
    await expect(map.getByText(newLabel, {exact: true})).toBeVisible();

    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await arrange(anonymous);
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        const published = renderedLayer(visitor, '.datavisool-project-release', component).locator('.a-map');
        await expect(published.getByText(newLabel, {exact: true})).toBeVisible();
        await expect(published.getByText(oldLabel, {exact: true})).toHaveCount(0);
    } finally {
        await anonymous.close();
    }
});

async function uploadModel(page: Page, headers: Record<string, string>, extension: string, mimeType: string, buffer: Buffer) {
    const name = `spatial-${randomUUID()}.${extension}`;
    const response = await page.request.post('/api/model/upload', {headers, multipart: {files: {name, mimeType, buffer}}});
    expect(response.ok()).toBe(true);
    const result = await response.json();
    expect(result).toMatchObject({code: 200, data: [{name, url: expect.stringMatching(/^\/static\/models\//)}]});
    return result.data[0] as {name: string; url: string};
}

async function expandSetting(inspector: Locator, label: string) {
    const section = inspector.getByRole('button', {name: label, exact: true});
    if (await section.getAttribute('aria-expanded') === 'false') await section.click();
}

function modelField(inspector: Locator, label: string) {
    return inspector.getByLabel(label, {exact: true});
}

async function chooseModel(page: Page, inspector: Locator, name: string) {
    await expandSetting(inspector, '模型源');
    await inspector.getByRole('button', {name: '从资源库选择', exact: true}).click();
    const picker = page.getByRole('dialog').filter({has: page.getByText('选择模型', {exact: true})});
    await picker.getByText(name, {exact: true}).click();
    await expect(picker).not.toBeVisible();
}

const stationaryCamera = {position: [0, 0, 5], target: [0, 0, 0], fov: 45, controls: {autoRotate: false}};

for (const [extension, mimeType, buffer] of [
    ['obj', 'text/plain', coloredObj],
    ['fbx', 'application/octet-stream', coloredFbx],
    ['glb', 'model/gltf-binary', glb],
    ['gltf', 'model/gltf+json', gltf],
] as const) test(`3D 从资源库载入 ${extension.toUpperCase()}，线框可切回原材质并在发布后实际绘制模型`, async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const {headers} = await editor(page);
    const asset = await uploadModel(page, headers, extension, mimeType, buffer);
    const component = await addSpatialComponent(page, 'ThreeModel');
    const inspector = await openComponentInspector(page, component, '样式');
    await expandSetting(inspector, '相机与控制');
    const rotate = modelField(inspector, '自动旋转').getByRole('switch');
    await expect(rotate).toBeChecked();
    await rotate.click();
    await chooseModel(page, inspector, asset.name);
    await expect(modelField(inspector, 'URL').getByRole('textbox')).toHaveValue(asset.url);
    await expect(modelField(inspector, '格式')).toContainText(extension.toUpperCase());
    const canvas = renderedLayer(page, '#designer-ds-content', component).locator('canvas');
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 20_000}).toBeGreaterThan(100);
    const standard = (await measureRedMesh(canvas)).pixels;

    await expandSetting(inspector, '显示设置');
    const mode = modelField(inspector, '模式').getByRole('combobox');
    await mode.click();
    await page.getByRole('option', {name: '线框', exact: true}).click();
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels).toBeLessThan(standard / 3);
    await mode.click();
    await page.getByRole('option', {name: '标准', exact: true}).click();
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels).toBeGreaterThan(standard * 0.8);
    await save(page);
    await page.reload();
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 20_000}).toBeGreaterThan(100);

    const published = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'ThreeModel');
        const visitor = await anonymous.newPage();
        const downloaded = visitor.waitForResponse(response => new URL(response.url()).pathname === asset.url);
        await visitor.goto(releaseUrl(published));
        expect((await downloaded).ok()).toBe(true);
        const publishedCanvas = renderedLayer(visitor, '.datavisool-project-release', component).locator('canvas');
        await expect.poll(async () => (await measureRedMesh(publishedCanvas)).pixels, {timeout: 20_000}).toBeGreaterThan(100);
    } finally {
        await anonymous.close();
    }
});

test('3D 白模切回标准材质，缩放和自动居中实际改变模型并随发布保留', async ({page, context, browser, baseURL}, info) => {
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const project = await editor(page);
    const asset = await uploadModel(page, project.headers, 'gltf', 'model/gltf+json', gltfWithNormals());
    const component = await addSpatialComponent(page, 'ThreeModel');
    await save(page);
    await setStoredStyle(page, project, component, {
        source: {url: asset.url, format: 'gltf'},
        camera: stationaryCamera,
    });
    await page.reload();
    const inspector = await openComponentInspector(page, component, '样式');
    const canvas = renderedLayer(page, '#designer-ds-content', component).locator('canvas');
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 20_000}).toBeGreaterThan(100);
    const original = await measureRedMesh(canvas);

    await expandSetting(inspector, '显示设置');
    const mode = modelField(inspector, '模式').getByRole('combobox');
    await mode.click();
    await page.getByRole('option', {name: '白模', exact: true}).click();
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels).toBeLessThan(10);
    await expect.poll(async () => (await measureRedMesh(canvas)).grayPixels).toBeGreaterThan(original.pixels * 0.7);
    await info.attach('带法线的白模像素', {contentType: 'application/json', body: JSON.stringify(await measureRedMesh(canvas))});
    await mode.click();
    await page.getByRole('option', {name: '标准', exact: true}).click();
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels).toBeGreaterThan(original.pixels * 0.8);

    const scale = modelField(inspector, '缩放').getByRole('spinbutton');
    await scale.fill('2');
    await scale.press('Tab');
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels).toBeGreaterThan(original.pixels * 2.8);
    const enlarged = await measureRedMesh(canvas);
    expect(enlarged.centerX).not.toBeNull();
    const center = modelField(inspector, '自动居中').getByRole('switch');
    await center.check();
    await expect.poll(async () => (await measureRedMesh(canvas)).centerX ?? Infinity).toBeLessThan(enlarged.centerX! - 10);
    const centered = await measureRedMesh(canvas);
    expect(centered.centerX).not.toBeNull();

    const verifyDrawing = async (display: Locator) => {
        await expect.poll(async () => (await measureRedMesh(display)).pixels, {timeout: 20_000})
            .toBeGreaterThan(original.pixels * 2.8);
        await expect.poll(async () => Math.abs(((await measureRedMesh(display)).centerX ?? Infinity) - centered.centerX!))
            .toBeLessThan(3);
    };
    await save(page);
    await page.reload();
    await verifyDrawing(canvas);
    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'ThreeModel');
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        await verifyDrawing(renderedLayer(visitor, '.datavisool-project-release', component).locator('canvas'));
    } finally {
        await anonymous.close();
    }
});

test('3D 白模也能正常照亮省略顶点法线的 glTF 模型', async ({page, context, browser, baseURL}, info) => {
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const project = await editor(page);
    const models: {id: string; url: string}[] = [];
    for (const input of [gltfWithNormals(), gltf]) {
        const asset = await uploadModel(page, project.headers, 'gltf', 'model/gltf+json', input);
        const id = await addSpatialComponent(page, 'ThreeModel');
        models.push({id, url: asset.url});
    }
    await save(page);
    for (const {id, url} of models) {
        await setStoredStyle(page, project, id, {
            source: {url, format: 'gltf'}, camera: stationaryCamera, display: {mode: 'clay'},
        });
    }

    const compareClay = async (target: Page, surface: string, stage: string) => {
        const canvas = (id: string) => renderedLayer(target, surface, id).locator('canvas');
        const sample = async (id: string) => {
            await expect.poll(async () => (await measureRedMesh(canvas(id))).neutralPixels, {timeout: 20_000}).toBeGreaterThan(100);
            return measureRedMesh(canvas(id), 12);
        };
        const [withNormals, withoutNormals] = await Promise.all(models.map(model => sample(model.id)));
        await info.attach(`${stage}白模像素`, {contentType: 'application/json', body: JSON.stringify({withNormals, withoutNormals})});
        expect(withNormals.neutralMean).not.toBeNull();
        expect(withoutNormals.neutralMean).not.toBeNull();
        expect(withoutNormals.neutralPixels).toBeGreaterThan(withNormals.neutralPixels * 0.9);
        expect.soft(Math.abs(withNormals.neutralMean! - withoutNormals.neutralMean!), `${stage}相同几何体的白模亮度`).toBeLessThan(15);
    };
    await page.reload();
    await compareClay(page, '#designer-ds-content', '编辑器');
    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'ThreeModel');
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        await compareClay(visitor, '.datavisool-project-release', '发布页');
    } finally {
        await anonymous.close();
    }
});

test('3D 两个使用同一资源的骨骼模型独立播放和暂停，发布后保持各自状态', async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const project = await editor(page);
    const asset = await uploadModel(page, project.headers, 'gltf', 'model/gltf+json', skinnedGltf());
    const animated = await addSpatialComponent(page, 'ThreeModel');
    const paused = await addSpatialComponent(page, 'ThreeModel');
    await save(page);
    const shared = {source: {url: asset.url, format: 'gltf'}, camera: stationaryCamera};
    await setStoredStyle(page, project, animated, {...shared, animation: {enabled: true, speed: 1}});
    await setStoredStyle(page, project, paused, {...shared, animation: {enabled: false, speed: 1}});

    const checkAnimation = async (target: Page, surface: string) => {
        const movingModel = renderedLayer(target, surface, animated).locator('canvas');
        const pausedModel = renderedLayer(target, surface, paused).locator('canvas');
        await expect.poll(async () => {
            const [moving, still] = await Promise.all([measureRedMesh(movingModel, 78), measureRedMesh(pausedModel, 78)]);
            return {
                visibleMovingModel: moving.pixels > 100,
                visiblePausedModel: still.pixels > 100,
                movingJointChangesPixels: moving.movement > 7,
                pausedJointIsStable: still.movement < 0.9,
            };
        }, {timeout: 18_000}).toEqual({
            visibleMovingModel: true, visiblePausedModel: true, movingJointChangesPixels: true, pausedJointIsStable: true,
        });
    };
    await page.reload();
    await checkAnimation(page, '#designer-ds-content');
    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'ThreeModel');
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        await checkAnimation(visitor, '.datavisool-project-release');
    } finally {
        await anonymous.close();
    }
});

test('3D 模型地址失效后更正，编辑器可重新绘制且保存的数据重开可用', async ({page, context, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const {headers} = await editor(page);
    const asset = await uploadModel(page, headers, 'obj', 'text/plain', coloredObj);
    const component = await addSpatialComponent(page, 'ThreeModel');
    const inspector = await openComponentInspector(page, component, '样式');
    await expandSetting(inspector, '相机与控制');
    await modelField(inspector, '自动旋转').getByRole('switch').click();
    await chooseModel(page, inspector, asset.name);
    const model = renderedLayer(page, '#designer-ds-content', component);
    const canvas = model.locator('canvas');
    const url = modelField(inspector, 'URL').getByRole('textbox');
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 20_000}).toBeGreaterThan(100);

    const missingPath = '/__fixture/spatial-missing.obj';
    await context.route(`**${missingPath}`, route => route.fulfill({status: 404}));
    const missed = page.waitForResponse(response => new URL(response.url()).pathname === missingPath);
    await url.fill(missingPath);
    expect((await missed).status()).toBe(404);
    const error = model.getByText('模型加载失败');
    await expect(error).toBeVisible();
    await url.fill(asset.url);
    await expect(error, '修正地址后应退出模型错误状态').toHaveCount(0);
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 12_000}).toBeGreaterThan(100);
    await save(page);
    await page.reload();
    await expect(error).toHaveCount(0);
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 20_000}).toBeGreaterThan(100);
});

test('3D 动画开关与已载入模型一致，开启后可设置播放速度', async ({page, context, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const {headers} = await editor(page);
    const asset = await uploadModel(page, headers, 'zip', 'application/zip', animatedModelArchive());
    expect(asset.url).toMatch(/\/scene\/motion\.gltf$/);
    const component = await addSpatialComponent(page, 'ThreeModel');
    const inspector = await openComponentInspector(page, component, '样式');
    await expandSetting(inspector, '相机与控制');
    await modelField(inspector, '自动旋转').getByRole('switch').click();
    await chooseModel(page, inspector, asset.name);
    await modelField(inspector, '格式').getByRole('combobox').click();
    await page.getByRole('option', {name: 'GLTF', exact: true}).click();

    await expandSetting(inspector, '动画设置');
    const animation = modelField(inspector, '播放动画').getByRole('switch');
    const canvas = renderedLayer(page, '#designer-ds-content', component).locator('canvas');
    const readAnimation = () => page.evaluate(id => window.DATAVISOOL_ENV.currentManager?.layerManager.controllers[id]
        ?.getConfig()?.style?.animation, component);
    await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 20_000}).toBeGreaterThan(100);
    await expect(animation).toBeChecked();
    await expect.poll(async () => (await measureRedMesh(canvas, 24)).movement).toBeGreaterThan(3);
    await animation.click();
    await expect(animation).not.toBeChecked();
    await expect.poll(async () => (await measureRedMesh(canvas, 24)).movement).toBe(0);
    await animation.click();
    await expect(animation).toBeChecked();
    await expect.poll(readAnimation).toMatchObject({enabled: true});
    await expect.poll(async () => (await measureRedMesh(canvas, 24)).movement, {message: '重新开启动画后应继续移动'}).toBeGreaterThan(3);
    const speed = modelField(inspector, '播放速度').getByRole('spinbutton');
    await expect(speed).toHaveValue('1');
    await speed.fill('0');
    await speed.press('Enter');
    await expect.poll(async () => (await measureRedMesh(canvas, 24)).movement).toBe(0);
    await speed.fill('1');
    await speed.press('Enter');
    await expect(speed).toHaveValue('1');
    await expect.poll(readAnimation).toMatchObject({enabled: true, speed: 1});
    await expect.poll(async () => (await measureRedMesh(canvas, 24)).movement, {message: '速度恢复为 1 后模型应继续移动'}).toBeGreaterThan(3);
});

test('3D ZIP 内 glTF 读取附属缓冲区，保存的动画开关和零速度决定实际画面', async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'ThreeModel');
    const project = await editor(page);
    const asset = await uploadModel(page, project.headers, 'zip', 'application/zip', animatedModelArchive());
    expect(asset.url).toMatch(/\/scene\/motion\.gltf$/);
    const component = await addSpatialComponent(page, 'ThreeModel');
    await save(page);
    const canvas = renderedLayer(page, '#designer-ds-content', component).locator('canvas');
    for (const animation of [{enabled: true, speed: 0}, {enabled: false, speed: 1}, {enabled: true, speed: 0.5}]) {
        await setStoredStyle(page, project, component, {
            source: {url: asset.url, format: 'gltf'},
            camera: {fov: 37, position: [0, 0, 6], target: [0, 0, 0], controls: {autoRotate: false}},
            animation,
        });
        await page.reload();
        await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 20_000}).toBeGreaterThan(100);
        if (animation.enabled && animation.speed > 0) {
            await expect.poll(async () => (await measureRedMesh(canvas, 30)).movement, {timeout: 12_000}).toBeGreaterThan(3);
        } else {
            await expect.poll(async () => (await measureRedMesh(canvas, 30)).movement).toBe(0);
        }
    }

    const published = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'ThreeModel');
        const visitor = await anonymous.newPage();
        const bufferPath = new URL('motion.bin', new URL(asset.url, baseURL)).pathname;
        const bufferLoaded = visitor.waitForResponse(response => new URL(response.url()).pathname === bufferPath);
        await visitor.goto(releaseUrl(published));
        expect((await bufferLoaded).ok()).toBe(true);
        const publishedCanvas = renderedLayer(visitor, '.datavisool-project-release', component).locator('canvas');
        await expect.poll(async () => (await measureRedMesh(publishedCanvas, 24)).movement, {timeout: 20_000}).toBeGreaterThan(3);
    } finally {
        await anonymous.close();
    }
});
