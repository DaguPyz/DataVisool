/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {login, uploadImage} from './editor-dock/support';
import {buildComponentPackage, probeComponentConfig, probeDetails, probeLabel, probeLayerConfig, probeLayerId} from './fixtures/real-app-plugin';

const phase = process.env.DATAVISOOL_E2E_DEPLOYMENT_PHASE;
const fixtureFile = process.env.DATAVISOOL_E2E_DEPLOYMENT_FIXTURE ?? '';
const loginPassword = process.env.DATAVISOOL_E2E_PASSWORD ?? '';
const imageId = 'deployment-image';
const textId = 'deployment-text';
const pluginVersion = '1.0.0';

test.skip(phase === undefined, '由部署验收脚本提供专用部署和测试数据');
test.use({trace: 'off', screenshot: 'off', video: 'off'});
test.setTimeout(90_000);

type PluginFixture = {id: string; entryUrl: string; createTime: string};
type DeploymentFixture = {projectId: string; releaseId: string; label: string; imageUrl: string; plugin?: PluginFixture};

function projectData(label: string, imageUrl: string, plugin?: PluginFixture) {
    return JSON.stringify({
        canvasManager: {width: 960, height: 540, adaptationType: 'none'},
        layerManager: {
            layerHeader: textId,
            layerTail: plugin ? probeLayerId : imageId,
            layerConfigs: {
                [textId]: {id: textId, type: 'BaseText', name: '部署文字', next: imageId, x: 20, y: 20, width: 480, height: 60, order: plugin ? 3 : 2},
                [imageId]: {id: imageId, type: 'BaseImage', name: '部署图片', prev: textId, x: 20, y: 100, width: 240, height: 180,
                    order: plugin ? 2 : 1, ...(plugin ? {next: probeLayerId} : {})},
                ...(plugin ? {[probeLayerId]: {...probeLayerConfig(plugin.id), prev: imageId}} : {}),
            },
            elemConfigs: {
                [textId]: {
                    base: {id: textId, type: 'BaseText', name: '部署文字'},
                    style: {color: '#fff', fontSize: 22},
                    data: {sourceType: 'static', staticData: {value: label}, value: label},
                },
                [imageId]: {
                    base: {id: imageId, type: 'BaseImage', name: '部署图片'},
                    style: {type: 'local', localUrl: imageUrl, opacity: 1},
                    data: {sourceType: 'static', value: ''},
                },
                ...(plugin ? {[probeLayerId]: probeComponentConfig(plugin.id)} : {}),
            },
        },
    });
}

async function installFixturePlugin(page: Page, headers: Awaited<ReturnType<typeof login>>): Promise<PluginFixture> {
    const id = `e2e.backup-${randomUUID().slice(0, 8)}`;
    const workspace = await mkdtemp(path.join(path.dirname(fixtureFile), 'plugin-'));
    try {
        const {file} = await buildComponentPackage(workspace, id, pluginVersion, 52, 4);
        const installed = await page.request.post('/api/app-plugins', {headers, multipart: {
            file: {name: `${id}-${pluginVersion}.zip`, mimeType: 'application/zip', buffer: await readFile(file)},
        }});
        const result = await installed.json();
        expect(result).toMatchObject({code: 200, data: {manifest: {id, version: pluginVersion}, entryUrl: expect.any(String)}});
        const response = await page.request.get(`/api/app-plugins/${id}/detail`, {headers});
        const record = await response.json();
        expect(record).toMatchObject({code: 200, data: {pluginId: id, createTime: expect.any(String), enabled: true}});
        return {id, entryUrl: result.data.entryUrl, createTime: record.data.createTime};
    } finally { await rm(workspace, {recursive: true, force: true}); }
}

async function createFixture(page: Page, headers: Awaited<ReturnType<typeof login>>): Promise<DeploymentFixture> {
    const label = `备份项目 ${randomUUID()}`;
    const imageUrl = await uploadImage(page, headers, `lifecycle-${randomUUID()}.png`);
    expect(imageUrl).toMatch(/^\/static\/images\//);
    const plugin = process.env.DATAVISOOL_E2E_DEPLOYMENT_PLUGIN === '1' ? await installFixturePlugin(page, headers) : undefined;
    const dataJson = projectData(label, imageUrl, plugin);
    const created = await page.request.post('/api/project/create', {headers, data: {name: label, dataJson}});
    const project = await created.json();
    expect(project).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});
    const projectId = project.data as string;
    const released = await page.request.post('/api/release/release', {headers, data: {
        projectId, releaseType: 'INCREMENT', dependencies: [{id: projectId, name: label, projectJson: dataJson, images: [path.basename(imageUrl)]}],
    }});
    const release = await released.json();
    expect(release).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});
    return {projectId, releaseId: release.data as string, label, imageUrl, plugin};
}

test('登录并打开已保存的项目，原有发布链接仍显示文字和上传图片', async ({page, browser, baseURL}) => {
    expect(phase).toMatch(/^(seed|verify)$/);
    expect(baseURL).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(path.isAbsolute(fixtureFile)).toBe(true);
    expect(path.basename(path.dirname(fixtureFile))).toMatch(/^datavisool-(docker-app|native)-smoke-/);
    expect(loginPassword.length).toBeGreaterThanOrEqual(8);
    const headers = await login(page, {username: 'admin', password: loginPassword});
    const fixture: DeploymentFixture = phase === 'seed'
        ? await createFixture(page, headers)
        : JSON.parse(await readFile(fixtureFile, 'utf8'));
    if (process.env.DATAVISOOL_E2E_DEPLOYMENT_PLUGIN === '1') expect(fixture.plugin).toBeDefined();
    if (fixture.plugin) {
        const plugin = fixture.plugin;
        const response = await page.request.get(`/api/app-plugins/${plugin.id}/detail`, {headers});
        expect(await response.json()).toMatchObject({code: 200, data: {
            pluginId: plugin.id, pluginVersion, enabled: true, entryUrl: plugin.entryUrl, createTime: plugin.createTime,
        }});
    }

    await page.goto(`/designer?id=${fixture.projectId}`);
    const editor = page.locator('#designer-ds-content');
    await expect(editor.getByText(fixture.label, {exact: true})).toBeVisible();
    await expect.poll(() => editor.locator(`#${imageId} img`).evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    if (fixture.plugin) await expect(editor.getByText(probeLabel(pluginVersion), {exact: true})).toBeVisible();

    const anonymous = await browser.newContext({baseURL});
    try {
        const visitor = await anonymous.newPage();
        await visitor.goto(`/release/${Buffer.from(fixture.releaseId).toString('base64')}`);
        const canvas = visitor.locator('.datavisool-project-release');
        await expect(canvas.getByText(fixture.label, {exact: true})).toBeVisible();
        const image = canvas.locator(`#${imageId} img`);
        // A release serves its own versioned copy, independent of the editor's private URL.
        const releasePath = await image.getAttribute('src');
        expect(releasePath).toMatch(/^\/api\/release\/assets\/\d+\/\d+\/\d+\/\d+\//);
        expect(releasePath?.split('/').slice(4, 7)).toEqual([fixture.releaseId, '1', fixture.releaseId]);
        expect(releasePath?.endsWith(fixture.imageUrl.slice('/static/images'.length))).toBe(true);
        await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
        if (fixture.plugin) {
            const component = canvas.locator(`[data-layer-transform="${probeLayerId}"]`);
            await expect(component.getByText(probeLabel(pluginVersion), {exact: true})).toBeVisible();
            await expect(component.locator('.e2e-plugin-probe')).toHaveCSS('border-left-width', '4px');
            await expect.poll(() => component.locator('img').evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(52);
            await component.getByRole('button', {name: '加载插件分块'}).click();
            await expect(component.getByText(probeDetails(pluginVersion), {exact: true})).toBeVisible();
        }
    } finally {
        await anonymous.close();
    }
    if (phase === 'seed') await writeFile(fixtureFile, JSON.stringify(fixture), {mode: 0o600, flag: 'wx'});
});
