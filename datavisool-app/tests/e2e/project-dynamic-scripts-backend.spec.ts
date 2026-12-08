/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type BrowserContext, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {login, publishProject, releaseUrl, setup} from './editor-dock/support';
import {responseData, transferCanvas, transferText} from './fixtures/project-transfer';

setup();

const scripts = '/api/dynamicScript';
const canvasLayer = 'script-lifecycle-title';
type Script = {id: string; name: string; url: string; projectId?: string};
type Project = {id: string; name: string};
type AuthHeaders = Record<string, string>;

async function createProject(page: Page, headers: AuthHeaders, name: string): Promise<Project> {
    const dataJson = JSON.stringify(transferCanvas([transferText(canvasLayer, name)]));
    const id = await responseData<string>(await page.request.post('/api/project/create', {headers, data: {name, dataJson}}));
    expect(id).toMatch(/^\d+$/);
    return {id, name};
}

function projectSettingsPath(project: Project) {
    return `/home/projectSetting/${project.id}`;
}

function scriptCode(attribute: string, value: string) {
    return `document.documentElement.setAttribute(${JSON.stringify(attribute)}, ${JSON.stringify(value)});`;
}

function scriptFile(name: string, attribute: string, value: string) {
    return {name, mimeType: 'text/javascript', buffer: Buffer.from(scriptCode(attribute, value))};
}

function scriptCard(page: Page, name: string) {
    return page.locator('article').filter({has: page.getByRole('heading', {name, exact: true})});
}

function scriptResponse(page: Page, path: string) {
    return page.waitForResponse(response => new URL(response.url()).pathname === `${scripts}/${path}`);
}

async function listScripts(page: Page, headers: AuthHeaders, projectId?: string) {
    return (await responseData<{records: Script[]}>(await page.request.post(`${scripts}/pageList`, {
        headers, data: {current: 1, size: 100, projectId},
    }))).records;
}

async function selectLocalScript(page: Page) {
    await page.getByRole('dialog').getByRole('combobox').click();
    await page.getByRole('option', {name: '本地脚本', exact: true}).click();
}

async function submitScript(page: Page, operation: '添加' | '替换') {
    const dialog = page.getByRole('dialog');
    const saved = scriptResponse(page, 'saveOrUpdate');
    await dialog.getByRole('button', {name: operation, exact: true}).click();
    expect(await responseData<boolean>(await saved)).toBe(true);
    await expect(dialog).toHaveCount(0);
}

async function addRemoteScript(page: Page, url: string) {
    await page.locator('header').getByRole('button', {name: '创建', exact: true}).click();
    await page.getByRole('dialog').getByPlaceholder('请输入脚本链接或 CDN 地址').fill(url);
    await submitScript(page, '添加');
}

async function expectProjectCanvas(page: Page, surface: string, project: Project) {
    await expect(page.locator(surface).getByText(project.name, {exact: true})).toBeVisible();
}

async function preview(page: Page) {
    const popup = page.waitForEvent('popup');
    await page.getByRole('button', {name: '预览项目', exact: true}).click();
    return popup;
}

test('项目本地脚本只作用于所属项目，替换和删除后发布链接仍执行各自版本', async ({page, browser, baseURL}) => {
    const headers = await login(page);
    const suffix = randomUUID().slice(0, 8);
    const main = await createProject(page, headers, `项目脚本甲-${suffix}`);
    const other = await createProject(page, headers, `项目脚本乙-${suffix}`);
    const mainMarker = `data-e2e-project-a-${suffix}`;
    const otherMarker = `data-e2e-project-b-${suffix}`;
    const globalMarker = `data-e2e-project-global-${suffix}`;
    const firstFile = scriptFile(`项目甲-${suffix}.js`, mainMarker, 'v1');
    const nextFile = scriptFile(`项目甲-${suffix}-替换.js`, mainMarker, 'v2');
    const globalFile = scriptFile(`全局-${suffix}.js`, globalMarker, 'global');
    const otherFile = scriptFile(`项目乙-${suffix}.js`, otherMarker, 'other');
    for (const [file, projectId] of [[globalFile, ''], [otherFile, other.id]] as const) {
        expect(await responseData<boolean>(await page.request.post(`${scripts}/saveOrUpdate`, {
            headers, multipart: {type: 'LOCAL', scriptFile: file, ...(projectId ? {projectId} : {})},
        }))).toBe(true);
    }

    await page.goto('/home/server');
    const search = page.getByPlaceholder('搜索项目并回车');
    await search.fill(main.name);
    await search.press('Enter');
    await page.getByRole('article', {name: main.name, exact: true}).getByRole('button', {name: '更多操作', exact: true}).click();
    await page.getByRole('menuitem', {name: '设置', exact: true}).and(page.locator('.datavisool-dropdown-item')).click();
    await expect(page).toHaveURL(projectSettingsPath(main));
    await expect(page.getByRole('heading', {name: '项目动态脚本'})).toBeVisible();
    await expect(page.getByText('暂无动态脚本', {exact: true})).toBeVisible();
    await page.locator('header').getByRole('button', {name: '创建', exact: true}).click();
    await selectLocalScript(page);
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(firstFile);
    await submitScript(page, '添加');
    await expect(scriptCard(page, firstFile.name)).toBeVisible();

    const [original] = await listScripts(page, headers, main.id);
    expect(original).toMatchObject({id: expect.any(String), name: firstFile.name, projectId: main.id});
    expect(await listScripts(page, headers, other.id)).toEqual([expect.objectContaining({name: otherFile.name, projectId: other.id})]);
    const globalNames = (await listScripts(page, headers)).map(script => script.name);
    expect(globalNames).toContain(globalFile.name);
    expect(globalNames).not.toContain(firstFile.name);
    expect(globalNames).not.toContain(otherFile.name);

    await page.goto(`/designer?id=${main.id}`);
    await expectProjectCanvas(page, '#designer-ds-content', main);
    await expect(page.locator('html')).toHaveAttribute(mainMarker, 'v1');
    await expect(page.locator('html')).toHaveAttribute(globalMarker, 'global');
    await expect(page.locator('html')).not.toHaveAttribute(otherMarker, /.+/);
    const firstPreview = await preview(page);
    try {
        await expectProjectCanvas(firstPreview, '.datavisool-project-view', main);
        await expect(firstPreview.locator('html')).toHaveAttribute(mainMarker, 'v1');
        await expect(firstPreview.locator('html')).toHaveAttribute(globalMarker, 'global');
    } finally {
        await firstPreview.close();
    }

    const originalRelease = await publishProject(page);
    const expectReleaseVersion = async (id: string, version: string) => {
        const anonymous = await browser.newContext({baseURL});
        try {
            const visitor = await anonymous.newPage();
            await visitor.goto(releaseUrl(id));
            await expectProjectCanvas(visitor, '.datavisool-project-release', main);
            await expect(visitor.locator('html')).toHaveAttribute(mainMarker, version);
            await expect(visitor.locator('html')).toHaveAttribute(globalMarker, 'global');
            await expect(visitor.locator('html')).not.toHaveAttribute(otherMarker, /.+/);
        } finally {
            await anonymous.close();
        }
    };
    await expectReleaseVersion(originalRelease, 'v1');

    await page.goto(projectSettingsPath(main));
    await scriptCard(page, firstFile.name).getByRole('button', {name: '替换', exact: true}).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(nextFile);
    await submitScript(page, '替换');
    await expect(scriptCard(page, nextFile.name)).toBeVisible();
    const [replacement] = await listScripts(page, headers, main.id);
    expect(replacement).toMatchObject({id: original.id, name: nextFile.name, projectId: main.id});
    expect(replacement.url).not.toBe(original.url);
    await page.goto(`/designer?id=${main.id}`);
    await expectProjectCanvas(page, '#designer-ds-content', main);
    await expect(page.locator('html')).toHaveAttribute(mainMarker, 'v2');
    await expectReleaseVersion(originalRelease, 'v1');

    const newRelease = await publishProject(page, {increment: true});
    expect(newRelease).not.toBe(originalRelease);
    await expectReleaseVersion(newRelease, 'v2');
    await page.goto(projectSettingsPath(main));
    await scriptCard(page, nextFile.name).getByRole('button', {name: '删除', exact: true}).click();
    const removed = scriptResponse(page, 'batchDel');
    await page.getByRole('dialog').getByRole('button', {name: '删除', exact: true}).click();
    expect(await responseData<boolean>(await removed)).toBe(true);
    await expect(page.getByText('暂无动态脚本', {exact: true})).toBeVisible();
    expect(await listScripts(page, headers, main.id)).toEqual([]);

    await page.goto(`/designer?id=${main.id}`);
    await expectProjectCanvas(page, '#designer-ds-content', main);
    await expect(page.locator('html')).not.toHaveAttribute(mainMarker, /.+/);
    await expect(page.locator('html')).toHaveAttribute(globalMarker, 'global');
    await page.goto(`/preview?id=${other.id}`);
    await expectProjectCanvas(page, '.datavisool-project-view', other);
    await expect(page.locator('html')).toHaveAttribute(otherMarker, 'other');
    await expect(page.locator('html')).toHaveAttribute(globalMarker, 'global');
    await expect(page.locator('html')).not.toHaveAttribute(mainMarker, /.+/);
    await expectReleaseVersion(originalRelease, 'v1');
    await expectReleaseVersion(newRelease, 'v2');
});

test('项目设置接受省略协议的 CDN 脚本地址，发布后仍从同一 CDN 加载', async ({page, browser, baseURL}) => {
    const headers = await login(page);
    const suffix = randomUUID().slice(0, 8);
    const project = await createProject(page, headers, `项目在线脚本-${suffix}`);
    const name = `cdn-script-${suffix}.js`;
    const cdn = `//scripts.datavisool-fixture.test/${name}`;
    const expectedUrl = `http:${cdn}`;
    const marker = `data-e2e-online-script-${suffix}`;
    const interceptScript = (context: BrowserContext) => context.route(expectedUrl, route => route.fulfill({
        contentType: 'application/javascript', body: scriptCode(marker, 'cdn-loaded'),
    }));
    await interceptScript(page.context());
    await page.goto(projectSettingsPath(project));
    await addRemoteScript(page, cdn);
    await expect(scriptCard(page, name)).toBeVisible();
    expect(await listScripts(page, headers, project.id)).toMatchObject([{projectId: project.id, name, url: cdn}]);

    await page.goto(`/designer?id=${project.id}`);
    await expectProjectCanvas(page, '#designer-ds-content', project);
    await expect(page.locator('html')).toHaveAttribute(marker, 'cdn-loaded');
    const release = await publishProject(page);
    const anonymous = await browser.newContext({baseURL});
    try {
        await interceptScript(anonymous);
        const visitor = await anonymous.newPage();
        await visitor.goto(releaseUrl(release));
        await expectProjectCanvas(visitor, '.datavisool-project-release', project);
        const snapshot = await responseData<{dataJson: string}>(await visitor.request.post('/api/release/getReleaseData', {data: {id: release}}));
        expect.soft(JSON.parse(snapshot.dataJson).dynamicScripts).toContainEqual({name, value: cdn});
        await expect(visitor.locator('html')).toHaveAttribute(marker, 'cdn-loaded');
    } finally {
        await anonymous.close();
    }
});

test('项目脚本删除搜索结果末页的唯一记录后回到有效页并保留项目范围', async ({page}) => {
    const headers = await login(page);
    const prefix = `scope-page-${randomUUID().slice(0, 8)}`;
    const project = await createProject(page, headers, prefix);
    const names = Array.from({length: 11}, (_, index) => `${prefix}-${String(index + 1).padStart(2, '0')}.js`);
    const unrelated = 'outside-search.js';
    for (const name of [...names, unrelated]) {
        expect(await responseData<boolean>(await page.request.post(`${scripts}/saveOrUpdate`, {
            headers, multipart: {type: 'REMOTE', name, projectId: project.id, url: `https://scripts.datavisool-fixture.test/${name}`},
        }))).toBe(true);
    }
    await page.goto(projectSettingsPath(project));
    const input = page.getByPlaceholder('搜索动态脚本');
    await input.fill(prefix);
    await input.press('Enter');
    await expect(page.getByText('第 1-10 条，共 11 条', {exact: true})).toBeVisible();
    const second = scriptResponse(page, 'pageList');
    await page.getByRole('button', {name: '第 2 页', exact: true}).click();
    const {records: [last]} = await responseData<{records: Script[]}>(await second);
    expect(last.projectId).toBe(project.id);
    await expect(scriptCard(page, last.name)).toBeVisible();

    const requests: {current: number; projectId: string; searchValue: string}[] = [];
    await page.route(`**${scripts}/pageList`, async route => {
        const {current, projectId, searchValue} = route.request().postDataJSON();
        requests.push({current, projectId, searchValue});
        // Limit retries when testing a build that repeatedly requests the now-empty page.
        if (requests.length > 2) {
            await route.fulfill({json: {code: 500, msg: '测试已截断重复分页请求'}});
        } else {
            await route.continue();
        }
    });
    await scriptCard(page, last.name).getByRole('button', {name: '删除', exact: true}).click();
    const response = scriptResponse(page, 'batchDel');
    await page.getByRole('dialog').getByRole('button', {name: '删除', exact: true}).click();
    expect(await responseData<boolean>(await response)).toBe(true);
    await expect.poll(() => requests, {timeout: 6000}).toEqual([2, 1].map(current => ({current, projectId: project.id, searchValue: prefix})));
    await expect(page.getByText('第 1-10 条，共 10 条', {exact: true})).toBeVisible();
    await expect(page.locator('article')).toHaveCount(10);
    await expect(scriptCard(page, last.name)).toHaveCount(0);
    await expect(scriptCard(page, unrelated)).toHaveCount(0);
    expect((await listScripts(page, headers, project.id)).map(script => script.name).sort())
        .toEqual([...names.filter(name => name !== last.name), unrelated].sort());
});

test('项目脚本重命名和批量删除收到失败响应后保留草稿和选择，可直接重试', async ({page}) => {
    const headers = await login(page);
    const suffix = randomUUID().slice(0, 8);
    const project = await createProject(page, headers, `项目脚本重试-${suffix}`);
    const original = `original-${suffix}.js`;
    const renamed = `renamed-${suffix}.js`;
    await page.goto(projectSettingsPath(project));
    await addRemoteScript(page, `https://scripts.datavisool-fixture.test/${original}`);
    const [before] = await listScripts(page, headers, project.id);
    expect(before.name).toBe(original);
    const dialog = page.getByRole('dialog');

    await scriptCard(page, original).getByRole('button', {name: '编辑', exact: true}).click();
    const input = dialog.getByPlaceholder('请输入脚本名称');
    await input.fill(renamed);
    await page.route(`**${scripts}/update`, route => route.fulfill({json: {code: 200, msg: '', data: false}}), {times: 1});
    const rejected = scriptResponse(page, 'update');
    await dialog.getByRole('button', {name: '确定', exact: true}).click();
    expect(await responseData<boolean>(await rejected)).toBe(false);
    await expect(page.getByText('保存失败', {exact: true})).toBeVisible();
    await expect(input).toHaveValue(renamed);
    await expect(scriptCard(page, original)).toBeVisible();
    expect(await listScripts(page, headers, project.id)).toEqual([before]);

    const saved = scriptResponse(page, 'update');
    await dialog.getByRole('button', {name: '确定', exact: true}).click();
    expect(await responseData<boolean>(await saved)).toBe(true);
    await expect(dialog).toHaveCount(0);
    await expect(scriptCard(page, renamed)).toBeVisible();
    const renamedRecord = {id: before.id, url: before.url, projectId: project.id, name: renamed};
    expect(await listScripts(page, headers, project.id)).toMatchObject([renamedRecord]);

    await scriptCard(page, renamed).getByRole('button', {name: '编辑', exact: true}).click();
    await input.fill(`discarded-${suffix}.js`);
    await dialog.getByRole('button', {name: '取消', exact: true}).click();
    await expect(scriptCard(page, renamed)).toBeVisible();
    await page.locator('header').getByRole('button', {name: '创建', exact: true}).click();
    await expect(dialog.getByPlaceholder('请输入脚本链接或 CDN 地址')).toHaveValue('');
    await expect(dialog.getByRole('button', {name: '添加', exact: true})).toBeVisible();
    await dialog.getByRole('button', {name: '取消', exact: true}).click();

    await page.route(`**${scripts}/batchDel`, route => route.fulfill({json: {code: 200, msg: '', data: false}}), {times: 1});
    await page.locator('header').getByRole('button', {name: '删除', exact: true}).click();
    const deleteRejected = scriptResponse(page, 'batchDel');
    await dialog.getByRole('button', {name: '删除', exact: true}).click();
    expect(await responseData<boolean>(await deleteRejected)).toBe(false);
    await expect(page.getByText('删除失败', {exact: true})).toBeVisible();
    await expect(scriptCard(page, renamed).getByRole('button', {name: '取消选择', exact: true})).toHaveAttribute('aria-pressed', 'true');
    expect(await listScripts(page, headers, project.id)).toMatchObject([renamedRecord]);

    const deleteRetried = scriptResponse(page, 'batchDel');
    await dialog.getByRole('button', {name: '删除', exact: true}).click();
    const deletion = await deleteRetried;
    expect(deletion.request().postDataJSON()).toEqual([before.id]);
    expect(await responseData<boolean>(deletion)).toBe(true);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('暂无动态脚本', {exact: true})).toBeVisible();
    expect(await listScripts(page, headers, project.id)).toEqual([]);
});

test('并发发布与替换时保留发布实际采用的脚本，未被发布引用的旧文件可清理', async ({page, browser, baseURL}) => {
    const headers = await login(page);
    const suffix = randomUUID().slice(0, 8);
    const project = await createProject(page, headers, `并发发布脚本-${suffix}`);
    const marker = `data-e2e-script-race-${suffix}`;
    const files = ['v0', 'v1', 'v2'].map(version => scriptFile(`race-${suffix}-${version}.js`, marker, version));
    const store = async (file: typeof files[number], id?: string) => responseData<boolean>(await page.request.post(`${scripts}/saveOrUpdate`, {
        headers, multipart: {type: 'LOCAL', projectId: project.id, scriptFile: file, ...(id ? {id} : {})},
    }));
    expect(await store(files[0])).toBe(true);
    const [initial] = await listScripts(page, headers, project.id);
    expect(await store(files[1], initial.id)).toBe(true);
    expect((await page.request.get(`/static/lib/${initial.url}`)).status()).toBe(404);
    const [before] = await listScripts(page, headers, project.id);
    expect(before).toMatchObject({id: initial.id, name: files[1].name});

    const projectJson = JSON.stringify(transferCanvas([transferText(canvasLayer, project.name)]));
    const [release, replaced] = await Promise.all([
        page.request.post('/api/release/release', {headers, data: {
            projectId: project.id, releaseType: 'INCREMENT', dependencies: [{id: project.id, name: project.name, projectJson}],
        }}).then(responseData<string>),
        store(files[2], initial.id),
    ]);
    expect(release).toMatch(/^\d+$/);
    expect(replaced).toBe(true);
    const [after] = await listScripts(page, headers, project.id);
    expect(after).toMatchObject({id: initial.id, name: files[2].name});

    const anonymous = await browser.newContext({baseURL});
    try {
        const view = await anonymous.newPage();
        const snapshot = await responseData<{dataJson: string}>(await view.request.post('/api/release/getReleaseData', {data: {id: release}}));
        const bundle = JSON.parse(snapshot.dataJson) as {dynamicScripts: {name: string; value: string}[]};
        const versions = [before, after];
        const installed = bundle.dynamicScripts.filter(script => script.name.startsWith(`race-${suffix}-`));
        expect(installed).toHaveLength(1);
        const index = versions.findIndex(script => script.name === installed[0].name);
        expect(index).toBeGreaterThanOrEqual(0);
        expect(installed[0].value).toBe(`static/lib/${versions[index].url}`);
        await view.goto(releaseUrl(release));
        await expectProjectCanvas(view, '.datavisool-project-release', project);
        await expect(view.locator('html')).toHaveAttribute(marker, `v${index + 1}`);
    } finally {
        await anonymous.close();
    }
});
