/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Locator, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import type {Map as MapLibreMap} from 'maplibre-gl';
import {editor, layers, open, openComponentInspector, publishProject, releaseUrl, renderedLayer, save, setup, uploadImage} from './editor-dock/support';
import {routeLocalComponentAssets} from './fixtures/component-assets';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

setup();
test.describe.configure({mode: 'parallel'});
test.use({actionTimeout: 15_000});

const builtins: {documents: {componentType: string}[]} = JSON.parse(readFileSync(new URL(
    '../../src/plugins/designer-runtime/internal/catalog/generated/component-document-index.json', import.meta.url,
), 'utf8'));
// The group and loop container use their own toolbar or context-menu entry.
const catalogTypes = builtins.documents.map(document => document.componentType)
    .filter(type => !['group', 'LoopContainer'].includes(type)).sort();

test('组件目录与内置组件测试矩阵一致，循环容器有独立添加入口', async ({page}) => {
    await editor(page);
    await open(page, '组件库');
    const items = page.locator('.dl-component-list .list-item[data-type]');
    await expect.poll(() => items.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-type')).sort()),
        {timeout: 15_000}).toEqual(catalogTypes);
    await open(page, '新建循环容器');
    await expect.poll(async () => (await layers(page)).map(layer => layer.type)).toEqual(['LoopContainer']);
});

for (const type of catalogTypes) {
    test(`${type} 从组件库添加，编辑、撤销重做、保存、预览和访客发布`, async ({page, browser, baseURL, context}) => {
        await routeLocalComponentAssets(context, baseURL!, type);
        const {id: projectId, headers} = await editor(page);
        await open(page, '组件库');
        await page.locator(`.dl-component-list .list-item[data-type="${type}"]`).dblclick();
        await expect.poll(async () => (await layers(page)).map(layer => layer.type)).toEqual([type]);
        const [{id, name: originalName}] = await layers(page);
        await expect(renderedLayer(page, '#designer-ds-content', id)).toBeVisible();
        const properties = await openComponentInspector(page, id);
        const name = properties.getByLabel('名称', {exact: true}).getByRole('textbox');
        const width = properties.getByLabel('宽度', {exact: true}).getByRole('spinbutton');
        await expect(name).toHaveValue(originalName);
        const originalWidth = Number(await width.inputValue());
        expect(originalWidth).toBeGreaterThan(0);
        const editedWidth = originalWidth + 17;
        await width.fill(String(editedWidth));
        await width.press('Enter');
        await expect.poll(() => renderedLayer(page, '#designer-ds-content', id).evaluate(layer => getComputedStyle(layer).width))
            .toBe(`${editedWidth}px`);

        await open(page, '撤销');
        await expect(width).toHaveValue(String(originalWidth));
        await open(page, '重做');
        await expect(width).toHaveValue(String(editedWidth));
        const label = `生命周期 ${type}`;
        await name.fill(label);
        await expect.poll(async () => (await layers(page))[0].name).toBe(label);

        await save(page);
        const response = await page.request.get(`/api/project/getProjectData/${projectId}`, {headers});
        const body = await response.json();
        expect(body.code).toBe(200);
        const data = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(body.data.dataJson));
        expect(data.layerManager.layerConfigs[id]).toMatchObject({id, type, name: label, width: editedWidth});

        await page.reload();
        await expect(renderedLayer(page, '#designer-ds-content', id)).toBeVisible();
        await openComponentInspector(page, id);
        await expect(name).toHaveValue(label);
        await expect(width).toHaveValue(String(editedWidth));

        const popup = page.waitForEvent('popup');
        await open(page, '预览项目');
        const preview = await popup;
        await expect(renderedLayer(preview, '.datavisool-project-view', id)).toBeVisible();
        await expect(preview.getByText('组件渲染异常', {exact: true})).toHaveCount(0);
        await preview.close();

        const published = await publishProject(page);
        const anonymous = await browser.newContext({baseURL});
        try {
            await routeLocalComponentAssets(anonymous, baseURL!, type);
            const visitor = await anonymous.newPage();
            await visitor.goto(releaseUrl(published));
            await expect(renderedLayer(visitor, '.datavisool-project-release', id)).toBeVisible();
            await expect(visitor.getByText('组件渲染异常', {exact: true})).toHaveCount(0);
            if (type === 'ThreeModel') {
                await expect(renderedLayer(visitor, '.datavisool-project-release', id).locator('canvas')).toBeVisible();
                await expect(visitor.getByText('模型加载失败', {exact: true})).toHaveCount(0);
            }
            if (type === 'MapLibreGis') {
                await expect(renderedLayer(visitor, '.datavisool-project-release', id).locator('.maplibregl-canvas')).toBeVisible();
            }
        } finally {
            await anonymous.close();
        }
    });
}

function chartData(page: Page, id: string) {
    return page.evaluate(layerId => window.DATAVISOOL_ENV?.currentManager?.layerManager.readComponentConfig(layerId)?.data, id);
}

async function openVideoSettings(inspector: Locator, title: string) {
    const accordion = inspector.getByRole('button', {name: title, exact: true});
    if (await accordion.getAttribute('aria-expanded') === 'false') await accordion.click();
}

async function checkPlayableVideo(video: Locator, file: string, poster: string) {
    await expect(video).toBeVisible();
    const pageUrl = video.page().url();
    await expect(video.locator('source').first()).toHaveAttribute('src', new URL(file, pageUrl).href);
    await expect(video).toHaveAttribute('poster', new URL(poster, pageUrl).href);
    await expect(video).toHaveCSS('object-fit', 'cover');
    await expect(video).toHaveJSProperty('autoplay', false);
    await expect(video).toHaveJSProperty('muted', true);
    await expect(video).toHaveJSProperty('loop', true);
    await expect(video).toHaveJSProperty('controls', true);
    await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
    await expect(video).toHaveJSProperty('paused', true);
}

test('视频资源替换失败后可恢复，预览和发布保留封面及播放设置', async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!);
    const {headers} = await editor(page);
    const upload = await page.request.post('/api/video/upload', {headers, multipart: {
        files: {
            name: `生命周期-${randomUUID()}.mov`,
            mimeType: 'video/quicktime',
            buffer: readFileSync(new URL('../../../测试资源/录屏2026-10-29 14.05.48.mov', import.meta.url)),
        },
    }});
    const body = await upload.json();
    expect(body).toMatchObject({code: 200, data: [{url: expect.stringMatching(/^\/static\//)}]});
    const file: string = body.data[0].url;
    const poster = await uploadImage(page, headers, `视频封面-${randomUUID()}.png`);
    await open(page, '组件库');
    await page.locator('.dl-component-list .list-item[data-type="BaseVideo"]').dblclick();
    await expect.poll(async () => (await layers(page)).map(layer => layer.type)).toEqual(['BaseVideo']);
    const [{id}] = await layers(page);
    const layer = renderedLayer(page, '#designer-ds-content', id);
    await expect(layer.getByText('请配置视频连接...', {exact: true})).toBeVisible();

    const inspector = await openComponentInspector(page, id);
    await page.locator('.designer-right .datavisool-config-menu').getByRole('button', {name: '样式', exact: true}).click();
    await openVideoSettings(inspector, '播放控制');
    const autoPlay = inspector.getByLabel('自动播放', {exact: true}).getByRole('switch');
    await expect(autoPlay).toBeChecked();
    await autoPlay.click();
    await inspector.getByLabel('循环播放', {exact: true}).getByRole('switch').click();
    await inspector.getByLabel('静音', {exact: true}).getByRole('switch').click();
    const controls = inspector.getByLabel('显示控件', {exact: true}).getByRole('switch');
    await expect(controls).toBeChecked();
    await controls.click();

    await openVideoSettings(inspector, '样式设置');
    await inspector.getByLabel('填充模式', {exact: true}).getByRole('combobox').click();
    await page.getByRole('option', {name: '覆盖 (Cover)', exact: true}).click();
    await openVideoSettings(inspector, '基础设置');
    const source = inspector.getByLabel('视频地址', {exact: true}).getByRole('textbox');
    await inspector.getByLabel('封面图', {exact: true}).getByRole('textbox').fill(poster);
    const missing = '/__fixture/missing-video.mov';
    await context.route(`**${missing}`, route => route.fulfill({status: 404}));
    const rejected = page.waitForResponse(response => new URL(response.url()).pathname === missing);
    await source.fill(missing);
    expect((await rejected).status()).toBe(404);
    const video = layer.locator('video');
    await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).networkState)).toBe(3);
    await expect(video).toHaveJSProperty('controls', false);

    await source.fill(file);
    await controls.click();
    await checkPlayableVideo(video, file, poster);
    await save(page);
    await page.reload();
    await checkPlayableVideo(renderedLayer(page, '#designer-ds-content', id).locator('video'), file, poster);

    const opened = page.waitForEvent('popup');
    await open(page, '预览项目');
    const preview = await opened;
    await checkPlayableVideo(renderedLayer(preview, '.datavisool-project-view', id).locator('video'), file, poster);
    await preview.close();

    const published = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!);
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(published));
        const player = renderedLayer(visitor, '.datavisool-project-release', id).locator('video');
        await checkPlayableVideo(player, file, poster);
        expect((await visitor.request.get(poster)).ok()).toBe(true);
        await player.evaluate(node => (node as HTMLVideoElement).play());
        await expect.poll(() => player.evaluate(node => (node as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
        await player.evaluate(node => {
            const media = node as HTMLVideoElement;
            media.pause();
            media.currentTime = 2;
        });
        await expect(player).toHaveJSProperty('paused', true);
        await expect.poll(() => player.evaluate(node => (node as HTMLVideoElement).currentTime)).toBeCloseTo(2, 1);
    } finally {
        await anonymous.close();
    }
});

function readMapCamera(page: Page, id: string) {
    return page.evaluate(layerId => {
        const layer = window.DATAVISOOL_ENV?.currentManager?.layerManager.controllers[layerId];
        const map = (layer as {getMap?: () => MapLibreMap | null})?.getMap?.();
        if (!map?.isStyleLoaded()) return null;
        const {lng, lat} = map.getCenter();
        return {
            center: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
            zoom: map.getZoom(),
            maxZoom: map.getMaxZoom(),
            scrollZoom: map.scrollZoom.isEnabled(),
            dragPan: map.dragPan.isEnabled(),
        };
    }, id);
}

test('MapLibre 视角接收零经纬度，编辑器和发布应用缩放约束与交互开关', async ({page, context, browser, baseURL}) => {
    await routeLocalComponentAssets(context, baseURL!, 'MapLibreGis');
    const {id: projectId, headers} = await editor(page);
    await open(page, '组件库');
    await page.locator('.dl-component-list .list-item[data-type="MapLibreGis"]').dblclick();
    await expect.poll(async () => (await layers(page)).map(layer => layer.type)).toEqual(['MapLibreGis']);
    const [{id}] = await layers(page);
    await expect.poll(() => readMapCamera(page, id), {timeout: 15_000}).not.toBeNull();
    const inspector = await openComponentInspector(page, id);
    const menu = page.locator('.designer-right .datavisool-config-menu');
    await menu.getByRole('button', {name: '视角', exact: true}).click();
    const field = (label: string) => inspector.locator('.mlgis-field')
        .filter({has: page.getByText(label, {exact: true})});
    for (const [label, value] of [['经度', '0'], ['纬度', '0'], ['缩放', '6'], ['最大缩放', '4']]) {
        const input = field(label).getByRole('spinbutton');
        await input.fill(value);
        await input.press('Enter');
        await expect(input).toHaveValue(value);
    }
    await inspector.getByRole('button', {name: '读取当前视角', exact: true}).click();
    await expect(inspector.getByText('0.000000, 0.000000', {exact: true})).toBeVisible();
    await menu.getByRole('button', {name: '交互', exact: true}).click();
    const scrollZoom = field('滚轮/触控板缩放').getByRole('switch');
    await expect(scrollZoom).toBeChecked();
    await scrollZoom.click();
    const expected = {center: [0, 0], zoom: 4, maxZoom: 4, scrollZoom: false, dragPan: true};
    await expect.poll(() => readMapCamera(page, id), {message: '编辑器地图立即应用视角及交互配置'}).toEqual(expected);
    await save(page);
    const persisted = await page.request.get(`/api/project/getProjectData/${projectId}`, {headers});
    const data = await persisted.json();
    expect(data.code).toBe(200);
    expect(JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(data.data.dataJson)).layerManager.elemConfigs[id].style)
        .toMatchObject({camera: {center: [0, 0], zoom: 6, constraints: {maxZoom: 4}}, interaction: {handlers: {scrollZoom: false}}});
    await page.reload();
    await expect.poll(() => readMapCamera(page, id), {message: '重开时恢复地图配置', timeout: 15_000}).toEqual(expected);

    const published = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await routeLocalComponentAssets(anonymous, baseURL!, 'MapLibreGis');
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(published));
        await expect(renderedLayer(visitor, '.datavisool-project-release', id).locator('.maplibregl-canvas')).toBeVisible();
        await expect.poll(() => readMapCamera(visitor, id), {timeout: 15_000}).toEqual(expected);
    } finally {
        await anonymous.close();
    }
});

for (const type of catalogTypes.filter(type => type.startsWith('Antd') || type === 'G2PlotCustom')) {
    test(`${type} 试跑并保存新数据，重开和发布后读取同一份数据`, async ({page, browser, baseURL, context}) => {
        await routeLocalComponentAssets(context, baseURL!);
        const {id: projectId, headers} = await editor(page);
        await open(page, '组件库');
        await page.locator(`.dl-component-list .list-item[data-type="${type}"]`).dblclick();
        await expect.poll(async () => (await layers(page)).map(layer => layer.type)).toEqual([type]);
        const [{id}] = await layers(page);
        await expect(renderedLayer(page, '#designer-ds-content', id).locator('canvas').first()).toBeVisible();
        await openComponentInspector(page, id);
        await page.locator('.designer-right .datavisool-config-menu').getByRole('button', {name: '数据', exact: true}).click();

        const initial = (await chartData(page, id))?.value;
        expect(initial).toBeDefined();
        if (Array.isArray(initial)) expect(initial.length).toBeGreaterThan(1);
        else expect(typeof initial).toBe('number');
        // Retain the chart's column names, numeric ranges and series shape while changing its dataset.
        const edited = Array.isArray(initial) ? initial.slice(1) : initial === 0 ? 0.5 : 0;
        const panel = page.locator('#datavisool-config-panel .data-config');
        const code = panel.locator('.CodeMirror').first();
        const setData = async (expression: string) => {
            await code.click();
            await page.keyboard.press('ControlOrMeta+a');
            await page.keyboard.insertText(expression);
        };

        if (type === 'AntdPie') {
            await setData('[{"type":');
            await panel.getByRole('button', {name: '测试', exact: true}).click();
            await expect(page.getByText('格式错误，请检查', {exact: true})).toBeVisible();
            expect((await chartData(page, id))?.value).toEqual(initial);
        }
        await setData(JSON.stringify(edited));
        await panel.getByRole('button', {name: '测试', exact: true}).click();
        const result = panel.locator('.CodeMirror').last();
        if (Array.isArray(edited)) {
            const column = Object.keys(edited[0])[0];
            await expect(result).toContainText(column);
        } else {
            await expect(result).toContainText(String(edited));
        }
        await panel.getByRole('button', {name: '保存', exact: true}).click();
        await expect.poll(async () => (await chartData(page, id))?.value).toEqual(edited);
        await save(page);
        const persisted = await page.request.get(`/api/project/getProjectData/${projectId}`, {headers});
        const data = await persisted.json();
        expect(data.code).toBe(200);
        expect(JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(data.data.dataJson)).layerManager.elemConfigs[id].data)
            .toMatchObject({sourceType: 'static', value: edited, staticData: {value: edited}});

        await page.reload();
        await expect.poll(async () => (await chartData(page, id))?.value).toEqual(edited);
        const releaseId = await publishProject(page);
        const anonymous = await browser.newContext({baseURL});
        try {
            await routeLocalComponentAssets(anonymous, baseURL!);
            const visitor = await anonymous.newPage();
            const releasedData = visitor.waitForResponse(response => new URL(response.url()).pathname === '/api/release/getReleaseData');
            await visitor.goto(releaseUrl(releaseId));
            const released = await (await releasedData).json();
            expect(released.code).toBe(200);
            const {projectJson} = JSON.parse(released.data.dataJson);
            expect(JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(projectJson)).layerManager.elemConfigs[id].data.value).toEqual(edited);
            await expect(renderedLayer(visitor, '.datavisool-project-release', id).locator('canvas').first()).toBeVisible({timeout: 20_000});
            await expect.poll(() => visitor.evaluate(layerId =>
                window.DATAVISOOL_ENV?.currentManager?.layerManager.controllers[layerId]?.getConfig()?.data?.value, id))
                .toEqual(edited);
            await expect(visitor.getByText('组件渲染异常', {exact: true})).toHaveCount(0);
        } finally {
            await anonymous.close();
        }
    });
}
