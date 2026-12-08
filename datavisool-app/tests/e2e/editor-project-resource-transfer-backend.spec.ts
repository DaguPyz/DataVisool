/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {expect, test, type Page} from '@playwright/test';
import {strFromU8, unzipSync, zipSync} from 'fflate';
import {editor, login, open, publishProject, releaseUrl, renderedLayer, setup, uploadImage} from './editor-dock/support';
import {measureRedMesh, routeLocalComponentAssets} from './fixtures/component-assets';
import {
    projectJson, responseData, startPlainExport, storeCanvas, submitImport, transferTarget, transferText,
} from './fixtures/project-transfer';
import {gltfWithBuffer, vertices} from './fixtures/triangle-model';

setup();
test.setTimeout(120_000);

const designer = '#designer-ds-content';
const fontLayer = 'archive-font';
const videoLayer = 'archive-video';
const modelLayer = 'archive-model';
const componentLayer = 'archive-component';

type Asset = {name: string; url: string};

async function uploadFont(page: Page, headers: Record<string, string>, family: string, buffer: Buffer) {
    const response = await page.request.post('/api/font/upload', {headers, multipart: {
        fontFile: {name: `${family}.ttf`, mimeType: 'font/ttf', buffer},
    }});
    expect(await responseData<boolean>(response)).toBe(true);
}

async function getComponent(page: Page, headers: Record<string, string>, name: string) {
    const {records} = await responseData<{records: {componentName: string; url: string}[]}>(
        await page.request.post('/api/remote/component/pageList', {headers, data: {searchValue: name, current: 1, size: 10}}),
    );
    expect(records).toEqual([expect.objectContaining({componentName: name, url: expect.stringMatching(/^\/static\/components\//)})]);
    return records[0];
}

async function expectLocalFile(page: Page, path: string, data: Buffer) {
    const url = new URL(path, page.url());
    expect(url.origin).toBe(new URL(page.url()).origin);
    const response = await page.request.get(url.href);
    expect(response.ok(), url.pathname).toBe(true);
    expect((await response.body()).equals(data), url.pathname).toBe(true);
}

test('独立实例迁移字体、视频、模型与组件，预览和匿名发布实际加载打包资源', async ({page, browser, baseURL}, testInfo) => {
    const target = transferTarget();
    const id = randomUUID();
    const fontFamily = `TransferFont-${id}`;
    const videoName = `课程片段-${id}.mov`;
    const modelName = `多文件模型-${id}.zip`;
    const componentName = `服务器组件-${id}.zip`;
    const componentType = `TransferComponent${id.replaceAll('-', '')}`;
    const componentText = '随项目包恢复的服务器组件';
    const componentMarker = `transferComponentAsset_${id}`;
    const projectMarker = `transferProjectScript_${id}`;
    const projectScriptName = `项目脚本-${id}.js`;
    const projectScript = Buffer.from(`globalThis[${JSON.stringify(projectMarker)}] = '已执行迁移的项目脚本';`);
    const label = Buffer.from('服务器组件包内的文字资源');
    const [fontBytes, conflictingFont, videoBytes] = await Promise.all([
        readFile(new URL('../../../测试资源/bea6c59f2bcb4a4e8e0bdb8a89c64e1f.ttf', import.meta.url)),
        readFile(new URL('../../../测试资源/caebdf62abd942e894c31423569ed51b.ttf', import.meta.url)),
        readFile(new URL('../../../测试资源/录屏2026-10-29 14.05.48.mov', import.meta.url)),
    ]);
    expect(fontBytes.equals(conflictingFont)).toBe(false);
    const modelJson = gltfWithBuffer('mesh.bin');
    const modelBytes = Buffer.from(zipSync({'mesh.gltf': modelJson, 'mesh.bin': vertices}));
    const componentEntry = Buffer.from(`(() => {
        const {AbstractDesignerController, AbstractDesignerDefinition} = window.DataVisoolSDK;
        const asset = new URL('assets/label.txt', document.currentScript.src);
        fetch(asset).then(response => response.ok ? response.text() : null)
            .then(text => { globalThis[${JSON.stringify(componentMarker)}] = text; }).catch(() => {});
        class TransferTextController extends AbstractDesignerController {
            async create(container, config, executor, index) {
                await super.create(container, config, executor, index);
                this.instance = document.createElement('div');
                this.instance.textContent = config.data.value;
                container.append(this.instance);
            }
            getConfig() { return this.config; }
            update(config) { this.config = {...this.config, ...config}; }
            changeData(value) { this.instance.textContent = value; }
            destroy() { this.instance?.remove(); super.destroy(); }
        }
        window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ = class extends AbstractDesignerDefinition {
            getBaseInfo() {
                return {compName: '迁移测试组件', compKey: ${JSON.stringify(componentType)},
                    categorize: 'info', width: 320, height: 100, source: 'remote'};
            }
            getController() { return TransferTextController; }
            getInitConfig() {
                return {base: {type: ${JSON.stringify(componentType)}}, data: {sourceType: 'static', value: ''}};
            }
            getChartImg() { return null; }
        };
    })();`);
    const componentBytes = Buffer.from(zipSync({'index.js': componentEntry, 'assets/label.txt': label}));

    await routeLocalComponentAssets(page.context(), baseURL!, 'ThreeModel');
    const source = await editor(page);
    const headers = source.headers;
    await uploadFont(page, headers, fontFamily, fontBytes);
    const [videos, models, poster] = await Promise.all([
        page.request.post('/api/video/upload', {headers, multipart: {
            files: {name: videoName, mimeType: 'video/quicktime', buffer: videoBytes},
        }}).then(responseData<Asset[]>),
        page.request.post('/api/model/upload', {headers, multipart: {
            files: {name: modelName, mimeType: 'application/zip', buffer: modelBytes},
        }}).then(responseData<Asset[]>),
        uploadImage(page, headers, `视频封面-${id}.png`),
    ]);
    expect(videos).toMatchObject([{name: videoName, url: expect.stringMatching(/^\/static\/videos\//)}]);
    expect(models).toMatchObject([{name: modelName, url: expect.stringMatching(/\/mesh\.gltf$/)}]);
    const [{url: videoUrl}] = videos;
    const [{url: modelUrl}] = models;
    expect(await responseData<boolean>(await page.request.post('/api/remote/component/upload', {headers, multipart: {
        componentFile: {name: componentName, mimeType: 'application/zip', buffer: componentBytes},
    }}))).toBe(true);
    expect(await responseData<boolean>(await page.request.post('/api/dynamicScript/saveOrUpdate', {headers, multipart: {
        projectId: source.id,
        type: 'LOCAL',
        scriptFile: {name: projectScriptName, mimeType: 'text/javascript', buffer: projectScript},
    }}))).toBe(true);
    await storeCanvas(page, source, [
        {...transferText(fontLayer, '项目包字体'), style: {fontFamily: `${fontFamily}, sans-serif`, fontSize: 26}},
        {id: videoLayer, type: 'BaseVideo', name: '随包视频', style: {
            src: videoUrl, poster, autoPlay: false, controls: true, muted: true, loop: true, objectFit: 'cover',
        }},
        {id: modelLayer, type: 'ThreeModel', name: '随包模型', style: {
            source: {url: modelUrl, format: 'gltf', type: 'local'},
            camera: {position: [0, 0, 5], target: [0, 0, 0], fov: 35, controls: {enable: false}},
            display: {autoCenter: true},
        }},
        {...transferText(componentLayer, componentText), type: componentType},
    ]);
    await expect(renderedLayer(page, designer, componentLayer).getByText(componentText, {exact: true})).toBeVisible();
    const archive = await startPlainExport(page);
    const archivePath = testInfo.outputPath('resource-transfer.zip');
    await archive.saveAs(archivePath);
    expect(await archive.failure()).toBeNull();
    const files = unzipSync(await readFile(archivePath));
    const manifest = JSON.parse(strFromU8(files['manifest.json']));
    expect(manifest.assets).toMatchObject({
        fonts: [{name: fontFamily}],
        videos: [{name: videoName}],
        images: [{name: `视频封面-${id}.png`}],
        models: [{name: modelName, entry: 'mesh.gltf', files: expect.arrayContaining([
            expect.objectContaining({path: 'mesh.gltf'}), expect.objectContaining({path: 'mesh.bin'}),
        ])}],
        components: [{name: componentName, blob: expect.stringMatching(/\.zip$/)}],
        dynamicScripts: [{name: projectScriptName, scope: 'PROJECT', ownerSourceProjectId: source.id}],
    });

    const targetContext = await browser.newContext({baseURL: target.url});
    try {
        await routeLocalComponentAssets(targetContext, target.url, 'ThreeModel');
        const targetPage = await targetContext.newPage();
        const targetProject = await editor(targetPage, await login(targetPage, target.account));
        const targetHeaders = targetProject.headers;
        await uploadFont(targetPage, targetHeaders, fontFamily, conflictingFont);
        const fonts = async () => responseData<Asset[]>(await targetPage.request.get('/api/font/list', {headers: targetHeaders}));
        const before = await fonts();
        const originalFont = before.find(font => font.name === fontFamily);
        expect(originalFont).toBeDefined();

        expect((await submitImport(targetPage, archivePath, '')).ok()).toBe(true);
        await expect(renderedLayer(targetPage, designer, componentLayer).getByText(componentText, {exact: true})).toBeVisible({timeout: 15_000});
        const state = JSON.parse(await projectJson(targetPage, targetProject.id, targetHeaders));
        const {elemConfigs} = state.layerManager;
        const importedFamily = elemConfigs[fontLayer].style.fontFamily.split(',')[0].trim().replace(/^['"]|['"]$/g, '');
        expect(importedFamily).toMatch(/^DV_[a-f0-9]{32}$/);
        expect(elemConfigs[fontLayer].style.fontFamily).toContain('sans-serif');
        const imported = await fonts();
        expect(imported).toContainEqual(originalFont);
        const importedFont = imported.find(font => font.name === importedFamily);
        expect(importedFont).toBeDefined();
        const importedVideo = new URL(elemConfigs[videoLayer].style.src, target.url);
        const importedPoster = new URL(elemConfigs[videoLayer].style.poster, target.url);
        const importedModel = new URL(elemConfigs[modelLayer].style.source.url, target.url);
        const importedComponent = await getComponent(targetPage, targetHeaders, componentName);
        const importedScripts = await responseData<Asset[]>(await targetPage.request.get('/api/dynamicScript/list', {
            headers: targetHeaders, params: {projectId: targetProject.id},
        }));
        expect(importedScripts).toEqual([expect.objectContaining({name: projectScriptName, url: expect.stringMatching(/\.js$/)})]);
        const globalScripts = await responseData<Asset[]>(await targetPage.request.get('/api/dynamicScript/list', {headers: targetHeaders}));
        expect(globalScripts.map(script => script.name)).not.toContain(projectScriptName);
        const sourcePoster = await page.request.get(poster);
        expect(sourcePoster.ok()).toBe(true);
        await Promise.all([
            expectLocalFile(targetPage, originalFont!.url, conflictingFont),
            expectLocalFile(targetPage, importedFont!.url, fontBytes),
            expectLocalFile(targetPage, importedVideo.href, videoBytes),
            expectLocalFile(targetPage, importedPoster.href, await sourcePoster.body()),
            expectLocalFile(targetPage, importedModel.href, modelJson),
            expectLocalFile(targetPage, new URL('mesh.bin', importedModel).href, vertices),
            expectLocalFile(targetPage, new URL('assets/label.txt', new URL(importedComponent.url, target.url)).href, label),
            expectLocalFile(targetPage, importedScripts[0].url, projectScript),
        ]);

        const checkRuntime = async (view: Page, surface: string) => {
            const text = renderedLayer(view, surface, fontLayer).locator('.base-text-component');
            await expect(text).toHaveText('项目包字体');
            expect(await text.evaluate(node => getComputedStyle(node).fontFamily)).toContain(importedFamily);
            await expect.poll(() => view.evaluate(family => [...document.fonts].some(face => face.family === family && face.status === 'loaded'),
                importedFamily)).toBe(true);
            const video = renderedLayer(view, surface, videoLayer).locator('video');
            await expect(video).toHaveJSProperty('currentSrc', importedVideo.href);
            await expect(video).toHaveAttribute('poster', importedPoster.href);
            await expect(video).toHaveJSProperty('muted', true);
            await expect(video).toHaveJSProperty('loop', true);
            await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
            const canvas = renderedLayer(view, surface, modelLayer).locator('canvas');
            await expect(canvas).toBeVisible();
            await expect.poll(async () => (await measureRedMesh(canvas)).pixels, {timeout: 15_000}).toBeGreaterThan(100);
            await expect(renderedLayer(view, surface, componentLayer).getByText(componentText, {exact: true})).toBeVisible();
            await expect.poll(() => view.evaluate(key => Reflect.get(globalThis, key), componentMarker)).toBe(label.toString());
            expect(await view.evaluate(key => Reflect.get(globalThis, key), projectMarker)).toBe('已执行迁移的项目脚本');
            return video;
        };

        const [preview] = await Promise.all([targetPage.waitForEvent('popup'), open(targetPage, '预览项目')]);
        try {
            await checkRuntime(preview, '.datavisool-project-view');
        } finally {
            await preview.close();
        }

        const published = await publishProject(targetPage);
        const anonymous = await browser.newContext({baseURL: target.url});
        try {
            await routeLocalComponentAssets(anonymous, target.url, 'ThreeModel');
            const visitor = await anonymous.newPage();
            await visitor.goto(releaseUrl(published));
            const playable = await checkRuntime(visitor, '.datavisool-project-release');
            await playable.evaluate(element => (element as HTMLVideoElement).play());
            await expect.poll(() => playable.evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
        } finally {
            await anonymous.close();
        }
    } finally {
        await targetContext.close();
    }
});
