/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import type {InstalledAppPlugin} from '@datavisool/sdk/plugin/contracts/appPluginLoader';
import {login, openComponentInspector, publishProject, releaseUrl, renderedLayer, save, setup} from './editor-dock/support';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil';
import {
    buildAppPlugin, buildComponentPackage, probeComponentConfig, probeComponentName, probeDetails, probeLabel,
    probeLayerConfig, probeLayerId, probePublishedLogo,
} from './fixtures/real-app-plugin';

setup();
test.setTimeout(120_000);

const api = '/api/app-plugins';
const versions = (id: string) => `${api}/${id}/versions`;
const dialog = (page: Page) => page.getByRole('dialog');
const noticeId = 'builtin-package-notice';
const notice = '内置组件一直可读';
const releaseSurface = '.datavisool-project-release';

function memberUrl(id: string, version: string, member: string) {
    return `/static/app-plugins/${id}/${version}/${member.split('/').map(segment => encodeURIComponent(segment)).join('/')}`;
}

async function management(page: Page, name: string, view: '卡片视图' | '列表视图') {
    await page.goto('/home/plugins');
    await page.getByRole('button', {name: view}).click();
    await page.getByLabel('搜索插件').fill(name);
}

function upload(page: Page, zip: string, id?: string) {
    const response = page.waitForResponse(result => result.request().method() === 'POST'
        && new URL(result.url()).pathname === (id ? versions(id) : api));
    const input = id ? dialog(page).getByLabel('更新版本') : page.getByLabel('上传插件', {exact: true});
    return Promise.all([response, input.setInputFiles(zip)]).then(([result]) => result.json());
}

async function record(page: Page, id: string, headers: Awaited<ReturnType<typeof login>>) {
    const response = await page.request.get(`${api}/${id}/detail`, {headers});
    const body = await response.json();
    expect(body.code).toBe(200);
    return body.data as InstalledAppPlugin;
}

async function uninstall(page: Page) {
    await dialog(page).getByRole('button', {name: '卸载', exact: true}).click();
    await dialog(page).getByRole('button', {name: '确认卸载', exact: true}).click();
    await expect(dialog(page)).toHaveCount(0);
}

async function openProbeEditor(page: Page, headers: Awaited<ReturnType<typeof login>>, pluginId: string,
    probeStyle?: Record<string, unknown>,
) {
    const snapshot = {
        canvasManager: {width: 960, height: 540, adaptationType: 'none'},
        layerManager: {
            layerHeader: noticeId,
            layerTail: probeLayerId,
            layerConfigs: {
                [noticeId]: {id: noticeId, type: 'BaseText', name: notice, next: probeLayerId, x: 20, y: 20, width: 500, height: 60, order: 2},
                [probeLayerId]: {...probeLayerConfig(pluginId), prev: noticeId},
            },
            elemConfigs: {
                [noticeId]: {base: {id: noticeId, type: 'BaseText', name: notice}, data: {sourceType: 'static', staticData: {value: notice}, value: notice}},
                [probeLayerId]: {...probeComponentConfig(pluginId), style: probeStyle},
            },
        },
    };
    const response = await page.request.post('/api/project/create', {headers, data: {
        name: `插件发布 ${randomUUID()}`, dataJson: JSON.stringify(snapshot),
    }});
    const result = await response.json();
    expect(result).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});
    await page.goto(`/designer?id=${result.data}`);
    return result.data as string;
}

async function checkRenderedPackage(page: Page, version: string, width: number, border: number) {
    const rendered = renderedLayer(page, releaseSurface, probeLayerId);
    await expect(rendered.getByText(probeLabel(version), {exact: true})).toBeVisible({timeout: 18_000});
    await expect(rendered.locator('.e2e-plugin-probe')).toHaveCSS('border-left-width', `${border}px`);
    const image = rendered.getByRole('img', {name: '已发布插件图片'});
    await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(width);
    return rendered;
}

function buildWorkbenchPackage(root: string, id: string, name: string, pageKey: string, version: string, label: string,
    failure?: {module?: string; activation?: string},
) {
    return buildAppPlugin(root, {id, version, name, category: 'workbench', requires: ['workbenchPages']}, {'entry.ts': `
import { createElement } from 'react';
import { workbenchPagesKey } from '@datavisool/sdk/plugin/contracts/workbenchPages';
${failure?.module ?? ''}

export function activate(context) {
    const page = context.get(workbenchPagesKey).registerPage({
        key: ${JSON.stringify(pageKey)}, menu: {label: ${JSON.stringify(label)}, order: 190},
        render: () => createElement('h1', null, ${JSON.stringify(label)}),
    });
    context.onStop(page);
    context.onDispose(page.dispose);
    ${failure?.activation ?? ''}
}
`});
}

const pluginRow = (page: Page, id: string) => page.getByRole('list', {name: '插件'}).getByRole('listitem')
    .filter({has: page.getByText(id, {exact: true})});
const closeDetail = (page: Page) => dialog(page).getByRole('button', {name: '关闭', exact: true}).click();

test('发布页加载实包里的图片、样式和分块，升级后旧页面还能读取旧版资源', async ({page, browser, baseURL}) => {
    const admin = await login(page);
    const anonymous = await browser.newContext({baseURL});
    const workspace = await mkdtemp(path.join(tmpdir(), 'datavisool-package-e2e-'));
    const id = `e2e.assets-${randomUUID().slice(0, 8)}`;
    const firstVersion = '1.0.0';
    const nextVersion = '1.1.0';
    const card = page.getByRole('article').filter({has: page.getByRole('heading', {name: probeComponentName, exact: true})});
    const loadLogo = async (version: string, width: number) => {
        const logo = card.locator('img');
        await expect(logo).toHaveAttribute('src', new URL(memberUrl(id, version, probePublishedLogo), baseURL).href);
        await expect.poll(() => logo.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(width);
    };
    try {
        const [v1, v2] = await Promise.all([
            buildComponentPackage(workspace, id, firstVersion, 56, 3),
            buildComponentPackage(workspace, id, nextVersion, 88, 7),
        ]);
        for (const artifact of [v1, v2]) expect(artifact.members).toEqual(expect.arrayContaining([
            'esm/入口 文件.mjs', probePublishedLogo, expect.stringMatching(/^chunks\/ProbeDetails-.*\.js$/), expect.stringMatching(/\.css$/),
        ]));
        const detailsMember = (members: string[]) => members.find(name => name.startsWith('chunks/ProbeDetails-'))!;

        await management(page, probeComponentName, '卡片视图');
        const installed = await upload(page, v1.file);
        expect(installed).toMatchObject({code: 200, data: {entryUrl: memberUrl(id, firstVersion, 'esm/入口 文件.mjs')}});
        await expect(card.getByText('已激活', {exact: true})).toBeVisible();
        await expect(card.getByText(`用于真实发布验证的组件 ${firstVersion}`, {exact: true})).toBeVisible();
        await loadLogo(firstVersion, 56);

        await card.getByRole('button', {name: probeComponentName}).click();
        const original = await record(page, id, admin);
        const rejected = await upload(page, v1.file, id);
        expect(rejected.code).not.toBe(200);
        await expect(dialog(page).getByRole('alert')).toContainText('版本已发布，无法覆盖');
        expect(await record(page, id, admin)).toEqual(original);
        await expect(dialog(page).getByText('已激活', {exact: true})).toBeVisible();

        await openProbeEditor(page, admin, id);
        await expect(renderedLayer(page, '#designer-ds-content', probeLayerId)
            .getByText(probeLabel(firstVersion), {exact: true})).toBeVisible();
        const release = await publishProject(page, {increment: true});
        const existing = await anonymous.newPage();
        const requests: string[] = [];
        existing.on('request', request => requests.push(new URL(request.url()).pathname));
        await existing.goto(releaseUrl(release));
        const oldView = await checkRenderedPackage(existing, firstVersion, 56, 3);
        const oldChunk = memberUrl(id, firstVersion, detailsMember(v1.members));
        expect(requests).not.toContain(oldChunk);

        await management(page, probeComponentName, '卡片视图');
        await card.getByRole('button', {name: probeComponentName}).click();
        expect(await upload(page, v2.file, id)).toMatchObject({code: 200});
        await expect(dialog(page).getByText(nextVersion, {exact: true})).toBeVisible();
        await expect(dialog(page).getByText('已激活', {exact: true})).toBeVisible();
        const upgraded = await record(page, id, admin);
        expect(upgraded).toMatchObject({pluginVersion: nextVersion, enabled: true, createTime: original.createTime});
        await dialog(page).getByRole('button', {name: '关闭', exact: true}).click();
        await loadLogo(nextVersion, 88);

        const oldResponse = existing.waitForResponse(response => new URL(response.url()).pathname === oldChunk);
        await oldView.getByRole('button', {name: '加载插件分块'}).click();
        expect((await oldResponse).ok()).toBe(true);
        await expect(oldView.getByText(probeDetails(firstVersion), {exact: true})).toBeVisible();
        const fresh = await anonymous.newPage();
        await fresh.goto(releaseUrl(release));
        const newView = await checkRenderedPackage(fresh, nextVersion, 88, 7);
        const newChunk = memberUrl(id, nextVersion, detailsMember(v2.members));
        const newResponse = fresh.waitForResponse(response => new URL(response.url()).pathname === newChunk);
        await newView.getByRole('button', {name: '加载插件分块'}).click();
        expect((await newResponse).ok()).toBe(true);
        await expect(newView.getByText(probeDetails(nextVersion), {exact: true})).toBeVisible();

        const cssMember = v2.members.find(name => name.endsWith('.css'))!;
        const styleUrl = new URL(memberUrl(id, nextVersion, cssMember), baseURL).href;
        const appliedStyles = page.locator(`link[rel="stylesheet"][href="${styleUrl}"]`);
        await expect(appliedStyles).toHaveCount(1);
        await card.getByRole('button', {name: probeComponentName}).click();
        await dialog(page).getByRole('button', {name: '停用', exact: true}).click();
        await expect(dialog(page).getByText('已停用', {exact: true})).toBeVisible();
        await dialog(page).getByRole('button', {name: '关闭', exact: true}).click();
        await expect(card.getByText('未激活', {exact: true})).toBeVisible();
        await expect(appliedStyles).toHaveCount(0);
        await loadLogo(nextVersion, 88);

        await card.getByRole('button', {name: probeComponentName}).click();
        await uninstall(page);
        await expect(card).toHaveCount(0);
        const assets = [
            ...v1.members.map(member => memberUrl(id, firstVersion, member)),
            ...v2.members.map(member => memberUrl(id, nextVersion, member)),
        ];
        const assetStatuses = await Promise.all(assets.map(async asset => (await fresh.request.get(asset)).status()));
        expect(assetStatuses).toEqual(assets.map(() => 404));
        const enabled = await (await fresh.request.get(`${api}/enabled`)).json();
        expect(enabled.data.map((entry: InstalledAppPlugin) => entry.manifest.id)).not.toContain(id);
        await fresh.reload();
        await expect(fresh.locator(releaseSurface).getByText(notice, {exact: true})).toBeVisible();
        await expect(newView.getByText(probeLabel(nextVersion), {exact: true})).toHaveCount(0);
    } finally {
        try {
            await anonymous.close();
            await page.request.post(`${api}/${id}/uninstall`, {headers: admin});
        } finally { await rm(workspace, {recursive: true, force: true}); }
    }
});

test('实包升级区分入口失败和激活失败，界面登记可回滚并在重试后恢复', async ({page, browser, baseURL}) => {
    const admin = await login(page);
    const workspace = await mkdtemp(path.join(tmpdir(), 'datavisool-package-e2e-'));
    const suffix = randomUUID().slice(0, 8);
    const id = `e2e.update-${suffix}`;
    const pageKey = `update-fixture-${suffix}`;
    const name = '工作台升级插件';
    const labels = [`插件原版入口 ${suffix}`, `入口失败版本 ${suffix}`, `重试恢复入口 ${suffix}`];
    const entryError = '测试入口初始化失败';
    const activationError = '测试登记页面后激活失败';
    const pkg = (version: string, label: string, failure?: {module?: string; activation?: string}) =>
        buildWorkbenchPackage(workspace, id, name, pageKey, version, label, failure);
    const menu = (target: Page, label: string) => target.getByRole('menuitem', {name: label, exact: true});
    const openDetail = (target: Page) => pluginRow(target, id).getByRole('button', {name, exact: true}).click();
    try {
        const [current, withBadEntry, failsActivation] = await Promise.all([
            pkg('1.0.0', labels[0]),
            pkg('1.1.0', labels[1], {module: `throw new Error(${JSON.stringify(entryError)});`}),
            pkg('1.2.0', labels[2], {module: 'let attempts = 0;', activation: `if (++attempts === 1) throw new Error(${JSON.stringify(activationError)});`}),
        ]);
        await management(page, name, '列表视图');
        expect(await upload(page, current.file)).toMatchObject({code: 200});
        await menu(page, labels[0]).click();
        await expect(page.getByRole('heading', {name: labels[0], exact: true})).toBeVisible();

        await menu(page, '插件管理').click();
        await page.getByLabel('搜索插件').fill(name);
        await openDetail(page);
        expect(await upload(page, withBadEntry.file, id)).toMatchObject({code: 200});
        await expect(dialog(page).getByText('入口加载失败', {exact: false}).first()).toBeVisible();
        await expect(dialog(page)).toContainText(entryError);
        await expect(dialog(page).getByText('1.0.0 · 已激活', {exact: true})).toBeVisible();
        expect(await record(page, id, admin)).toMatchObject({pluginVersion: '1.1.0', enabled: true});
        await closeDetail(page);
        await menu(page, labels[0]).click();
        await expect(page.getByRole('heading', {name: labels[0], exact: true})).toBeVisible();

        const reopened = await browser.newContext({baseURL});
        try {
            const another = await reopened.newPage();
            await login(another);
            await expect(menu(another, '控制台')).toBeVisible();
            await expect(menu(another, labels[0])).toHaveCount(0);
            await expect(menu(another, labels[1])).toHaveCount(0);
            await management(another, name, '列表视图');
            await openDetail(another);
            await expect(dialog(another)).toContainText(entryError);
        } finally { await reopened.close(); }

        await menu(page, '插件管理').click();
        await page.getByLabel('搜索插件').fill(name);
        await openDetail(page);
        expect(await upload(page, failsActivation.file, id)).toMatchObject({code: 200});
        await expect(dialog(page)).toContainText(activationError);
        expect(await record(page, id, admin)).toMatchObject({pluginVersion: '1.2.0', enabled: true});
        await closeDetail(page);
        await expect(menu(page, labels[0])).toHaveCount(0);
        await expect(menu(page, labels[2])).toHaveCount(0);

        await openDetail(page);
        await dialog(page).getByRole('button', {name: '重试激活', exact: true}).click();
        await expect(dialog(page).getByText('已激活', {exact: true})).toBeVisible();
        await expect(dialog(page).locator('pre')).toHaveCount(0);
        await closeDetail(page);
        await menu(page, labels[2]).click();
        await expect(page.getByRole('heading', {name: labels[2], exact: true})).toBeVisible();
        await menu(page, '插件管理').click();
        await page.getByLabel('搜索插件').fill(name);
        await openDetail(page);
        await uninstall(page);
        await expect(menu(page, labels[2])).toHaveCount(0);
    } finally {
        try { await page.request.post(`${api}/${id}/uninstall`, {headers: admin}); }
        finally { await rm(workspace, {recursive: true, force: true}); }
    }
});

test('插件激活失败时，管理详情显示多个底层错误原因', async ({page}, info) => {
    const admin = await login(page);
    const workspace = await mkdtemp(path.join(tmpdir(), 'datavisool-package-e2e-'));
    const suffix = randomUUID().slice(0, 8);
    const id = `e2e.diagnostics-${suffix}`;
    const name = '插件诊断示例';
    const reasons = ['示例服务初始化问题', '示例面板资源初始化问题'];
    try {
        const plugin = await buildWorkbenchPackage(workspace, id, name, `diagnostics-fixture-${suffix}`,
            '1.0.0', `诊断示例入口 ${suffix}`, {
                activation: `throw new AggregateError([${reasons.map(reason => `new Error(${JSON.stringify(reason)})`).join(', ')}], '插件初始化有多项失败');`,
            });
        await management(page, name, '列表视图');
        expect(await upload(page, plugin.file)).toMatchObject({code: 200});
        await expect(pluginRow(page, id).getByText('激活失败', {exact: true})).toBeVisible();
        await pluginRow(page, id).getByRole('button', {name, exact: true}).click();
        await expect(dialog(page)).toContainText('插件初始化有多项失败');
        const diagnostics = dialog(page).locator('pre');
        await expect(diagnostics).toBeVisible();
        await info.attach('页面上的插件诊断', {contentType: 'text/plain', body: await dialog(page).innerText()});
        for (const reason of reasons) await expect.soft(dialog(page)).toContainText(reason, {timeout: 1500});
    } finally {
        try { await page.request.post(`${api}/${id}/uninstall`, {headers: admin}); }
        finally { await rm(workspace, {recursive: true, force: true}); }
    }
});

test('插件停用请求中断后，运行状态依据服务器实际提交结果恢复', async ({page}) => {
    const admin = await login(page);
    const workspace = await mkdtemp(path.join(tmpdir(), 'datavisool-package-e2e-'));
    const suffix = randomUUID().slice(0, 8);
    const id = `e2e.withdraw-${suffix}`;
    const name = '停用恢复插件';
    const label = `停用恢复入口 ${suffix}`;
    const operationUrl = `**${api}/${id}/enabled`;
    const menu = page.getByRole('menuitem', {name: label, exact: true});
    const openDetail = () => pluginRow(page, id).getByRole('button', {name, exact: true}).click();
    const disable = () => dialog(page).getByRole('button', {name: '停用', exact: true}).click();
    try {
        const plugin = await buildWorkbenchPackage(workspace, id, name, `withdraw-fixture-${suffix}`, '1.0.0', label);
        await management(page, name, '列表视图');
        expect(await upload(page, plugin.file)).toMatchObject({code: 200});
        await expect(menu).toBeVisible();

        await page.route(operationUrl, route => route.abort('failed'), {times: 1});
        await openDetail();
        await disable();
        await expect(dialog(page).getByRole('alert')).toBeVisible();
        await expect(dialog(page).getByText('已激活', {exact: true})).toBeVisible();
        expect((await record(page, id, admin)).enabled).toBe(true);
        await closeDetail(page);
        await menu.click();
        await expect(page.getByRole('heading', {name: label, exact: true})).toBeVisible();

        let committed: unknown;
        await page.route(operationUrl, async route => {
            try { committed = await (await route.fetch()).json(); }
            finally { await route.abort('failed'); }
        }, {times: 1});
        await page.getByRole('menuitem', {name: '插件管理'}).click();
        await page.getByLabel('搜索插件').fill(name);
        await openDetail();
        await disable();
        await expect(dialog(page).getByRole('alert')).toBeVisible();
        expect(committed).toMatchObject({code: 200, data: true});
        expect((await record(page, id, admin)).enabled).toBe(false);
        await expect(dialog(page).getByText('已停用', {exact: true})).toBeVisible();
        await expect(dialog(page).getByText('未激活', {exact: true})).toBeVisible();
        await closeDetail(page);
        await expect(menu).toHaveCount(0);

        await management(page, name, '列表视图');
        await expect(pluginRow(page, id).getByText('已停用', {exact: true})).toBeVisible();
        await expect(menu).toHaveCount(0);
        await openDetail();
        await dialog(page).getByRole('button', {name: '启用', exact: true}).click();
        await expect(dialog(page).getByText('已激活', {exact: true})).toBeVisible();
        await closeDetail(page);
        await expect(menu).toBeVisible();
    } finally {
        try { await page.request.post(`${api}/${id}/uninstall`, {headers: admin}); }
        finally { await rm(workspace, {recursive: true, force: true}); }
    }
});

test('普通账号可使用已启用插件，访问管理页和读取安装资料仍受权限限制', async ({page, browser, baseURL}) => {
    const admin = await login(page);
    const workspace = await mkdtemp(path.join(tmpdir(), 'datavisool-package-e2e-'));
    const regularContext = await browser.newContext({baseURL});
    const suffix = randomUUID().slice(0, 8);
    const id = `e2e.read-${suffix}`;
    const name = '普通账号可用插件';
    const key = `allowed-fixture-${suffix}`;
    const label = `普通账号插件入口 ${suffix}`;
    const account = {username: `plugin_user_${suffix}`, password: `Fixture-${randomUUID()}-1!`};
    let accountId: string | undefined;
    try {
        const created = await page.request.post('/api/user/create', {headers: admin, data: {...account, name: account.username}});
        const reply = await created.json();
        expect(reply.code).toBe(200);
        accountId = String(reply.data);
        expect(accountId).toMatch(/^\d+$/);
        const archive = await buildWorkbenchPackage(workspace, id, name, key, '1.0.0', label);
        await management(page, name, '列表视图');
        expect(await upload(page, archive.file)).toMatchObject({code: 200});

        const regular = await regularContext.newPage();
        const headers = await login(regular, account);
        await expect(regular.getByRole('menuitem', {name: '插件管理'})).toHaveCount(0);
        await regular.getByRole('menuitem', {name: label, exact: true}).click();
        await expect(regular.getByRole('heading', {name: label, exact: true})).toBeVisible();
        await Promise.all([
            expect(regular.waitForRequest(request => new URL(request.url()).pathname === api, {timeout: 1500})).rejects.toThrow(/Timeout/),
            regular.goto('/home/plugins'),
        ]);
        await expect(regular.getByText('无权访问此页面')).toBeVisible();
        const denied = await regular.request.get(`${api}/${id}/detail`, {headers});
        expect(denied.ok() && (await denied.json()).code === 200).toBe(false);
        const enabled = await (await regular.request.get(`${api}/enabled`)).json();
        const published = enabled.data.find((item: InstalledAppPlugin) => item.manifest.id === id);
        expect(published).toEqual({manifest: expect.objectContaining({id, version: '1.0.0'}), entryUrl: expect.any(String)});
        expect((await regular.request.get(published.entryUrl)).ok()).toBe(true);
    } finally {
        try {
            await regularContext.close();
            await page.request.post(`${api}/${id}/uninstall`, {headers: admin});
            if (accountId) await page.request.post('/api/user/batchDel', {headers: admin, data: [accountId]});
        } finally { await rm(workspace, {recursive: true, force: true}); }
    }
});

test('卸载组件插件后保存项目仍保留图层和配置，同版本重装可恢复原项目和发布页', async ({page, browser, baseURL}) => {
    const admin = await login(page);
    const workspace = await mkdtemp(path.join(tmpdir(), 'datavisool-package-e2e-'));
    const id = `e2e.preserve-${randomUUID().slice(0, 8)}`;
    const version = '1.0.0';
    const customStyle = {caption: '应保留的外部组件配置', controls: {width: 173, active: false}};
    const component = renderedLayer(page, '#designer-ds-content', probeLayerId);
    try {
        const archive = await buildComponentPackage(workspace, id, version, 56, 3);
        await management(page, probeComponentName, '列表视图');
        expect(await upload(page, archive.file)).toMatchObject({code: 200});
        const project = await openProbeEditor(page, admin, id, customStyle);
        await expect(component.getByText(probeLabel(version), {exact: true})).toBeVisible();
        const release = await publishProject(page, {increment: true});

        await management(page, probeComponentName, '列表视图');
        await pluginRow(page, id).getByRole('button', {name: probeComponentName, exact: true}).click();
        await uninstall(page);
        await page.goto(`/designer?id=${project}`);
        await expect(page.locator('#designer-ds-content').getByText(notice, {exact: true})).toBeVisible();
        await expect(component.getByText(probeLabel(version), {exact: true})).toHaveCount(0);
        const properties = await openComponentInspector(page, noticeId);
        const name = properties.getByLabel('名称', {exact: true}).getByRole('textbox');
        await name.fill('插件缺席时编辑的内置图层');
        await name.press('Enter');
        await save(page);
        const response = await page.request.get(`/api/project/getProjectData/${project}`, {headers: admin});
        const body = await response.json();
        expect(body.code).toBe(200);
        const saved = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(body.data.dataJson));
        expect(saved.layerManager.layerConfigs[noticeId].name).toBe('插件缺席时编辑的内置图层');
        expect.soft(saved.layerManager.layerConfigs[probeLayerId]).toMatchObject({
            type: probeLayerConfig(id).type, prev: noticeId, x: probeLayerConfig(id).x, width: probeLayerConfig(id).width,
        });
        expect.soft(saved.layerManager.elemConfigs[probeLayerId]).toMatchObject({...probeComponentConfig(id), style: customStyle});

        await management(page, probeComponentName, '列表视图');
        expect(await upload(page, archive.file)).toMatchObject({code: 200});
        await expect(pluginRow(page, id).getByText('已激活', {exact: true})).toBeVisible();
        await page.goto(`/designer?id=${project}`);
        await expect(component.getByText(probeLabel(version), {exact: true})).toBeVisible();
        const anonymous = await browser.newContext({baseURL});
        try {
            const visitor = await anonymous.newPage();
            await visitor.goto(releaseUrl(release));
            await checkRenderedPackage(visitor, version, 56, 3);
        } finally { await anonymous.close(); }
    } finally {
        try { await page.request.post(`${api}/${id}/uninstall`, {headers: admin}); }
        finally { await rm(workspace, {recursive: true, force: true}); }
    }
});
