/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type APIRequestContext, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {editor, login, publishProject, releaseUrl, setup} from './editor-dock/support';

setup();

const listPath = '/api/release/pageList';
const updatePath = '/api/release/update';
const deletePath = '/api/release/batchDel';

function rows(page: Page) {
    return page.locator('section[data-view] article');
}

function row(page: Page, id: string) {
    return rows(page).filter({has: page.locator(`#release-status-${id}`)});
}

function topDelete(page: Page) {
    return page.locator('header').filter({has: page.getByRole('heading', {name: '发布管理'})})
        .getByRole('button', {name: '删除', exact: true});
}

function waitForResponse(page: Page, path: string) {
    return page.waitForResponse(response => new URL(response.url()).pathname === path);
}

async function search(page: Page, keyword: string) {
    const requested = page.waitForResponse(response => new URL(response.url()).pathname === listPath
        && response.request().postDataJSON()?.searchValue === keyword);
    const input = page.getByPlaceholder('搜索已发布项目');
    await input.fill(keyword);
    await input.press('Enter');
    const response = await requested;
    const body = await response.json();
    expect(body.code).toBe(200);
    return {params: response.request().postDataJSON(), records: body.data.records as {id: string; name: string}[]};
}

async function seedReleases(client: APIRequestContext, headers: Record<string, string>, names: string[]) {
    const create = await client.post('/api/project/create', {headers, data: {
        name: names[0], dataJson: JSON.stringify({canvasManager: {width: 960, height: 540}}),
    }});
    const created = await create.json();
    expect(created).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});
    const projectId = created.data as string;

    const records: {id: string; name: string}[] = [];
    for (const name of names) {
        const dataJson = JSON.stringify({
            canvasManager: {width: 960, height: 540},
            layerManager: {
                layerHeader: 'published-text', layerTail: 'published-text',
                layerConfigs: {'published-text': {id: 'published-text', type: 'BaseText', name, x: 20, y: 20, width: 800, height: 60, order: 1}},
                elemConfigs: {'published-text': {
                    base: {id: 'published-text', type: 'BaseText', name},
                    style: {color: '#fff', fontSize: 22},
                    data: {sourceType: 'static', staticData: {value: name}, value: name},
                }},
            },
        });
        const response = await client.post('/api/release/release', {headers, data: {
            projectId, releaseType: 'INCREMENT', dependencies: [{id: projectId, name, projectJson: dataJson}],
        }});
        const published = await response.json();
        expect(published).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});
        records.push({name, id: published.data});
    }
    return records;
}

test('发布搜索只发一次请求，换页保留筛选，重新搜索回到第一页并清除旧选择', async ({page}) => {
    const headers = await login(page);
    const prefix = `搜索发布-${randomUUID().slice(0, 8)}`;
    await seedReleases(page.request, headers, Array.from({length: 13}, (_, index) =>
        index === 12 ? `不同关键字-${prefix.slice(-8)}` : `${prefix}-${String(index + 1).padStart(2, '0')}`));
    await page.goto('/home/releaseManagement');
    const first = await search(page, prefix);
    expect(first.records).toHaveLength(10);
    await expect(page.getByText('第 1-10 条，共 12 条', {exact: true})).toBeVisible();
    await row(page, first.records[0].id).getByRole('button', {name: '选择项目'}).click();

    const next = waitForResponse(page, listPath);
    await page.getByRole('button', {name: '第 2 页', exact: true}).click();
    expect.soft((await next).request().postDataJSON()).toMatchObject({current: 2, searchValue: prefix});
    await expect.soft(page.getByText('第 11-12 条，共 12 条', {exact: true})).toBeVisible({timeout: 2500});
    await expect(rows(page).getByRole('button', {name: '选择项目', pressed: true})).toHaveCount(0);

    const [target] = first.records;
    await rows(page).filter({hasNot: page.locator(`#release-status-${target.id}`)})
        .first().getByRole('button', {name: '选择项目'}).click();
    const requests: number[] = [];
    page.on('request', request => {
        if (new URL(request.url()).pathname === listPath && request.postDataJSON()?.searchValue === target.name) {
            requests.push(request.postDataJSON().current);
        }
    });
    const narrowed = await search(page, target.name);
    expect.soft(narrowed.records.map(item => item.id)).toEqual([target.id]);
    await topDelete(page).click();
    await expect.soft(page.getByText('请选择要删除的项目', {exact: true})).toBeVisible({timeout: 2500});
    await expect.soft(page.getByRole('dialog')).toHaveCount(0, {timeout: 2500});
    expect(requests).toEqual([1]);
});

test('切换发布视图保留当前选择，取消批量删除不写入，确认删除最后一页后返回仍匹配的记录', async ({page, browser, baseURL}) => {
    const headers = await login(page);
    const prefix = `批量删除-${randomUUID().slice(0, 8)}`;
    const records = await seedReleases(page.request, headers, Array.from({length: 12}, (_, index) => `${prefix}-${index + 1}`));
    const [unrelated] = await seedReleases(page.request, headers, [`其他发布-${prefix.slice(-8)}`]);
    await page.goto('/home/releaseManagement');
    const first = await search(page, prefix);
    const firstPageIds = new Set(first.records.map(record => record.id));
    const removed = records.filter(record => !firstPageIds.has(record.id));
    expect(removed).toHaveLength(2);

    await page.getByRole('button', {name: '第 2 页', exact: true}).click();
    await expect(page.getByText('第 11-12 条，共 12 条', {exact: true})).toBeVisible();
    for (const {id} of removed) await expect(row(page, id)).toBeVisible();
    await page.getByRole('button', {name: '全选', exact: true}).click();
    await page.getByRole('button', {name: '卡片视图'}).click();
    await expect(page.locator('section[data-view="cards"]')).toBeVisible();
    const selected = rows(page).getByRole('button', {name: '选择项目', pressed: true});
    await expect(selected).toHaveCount(2);

    const requests: string[][] = [];
    page.on('request', request => {
        if (new URL(request.url()).pathname === deletePath) requests.push(request.postDataJSON());
    });
    await topDelete(page).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', {name: '取消', exact: true}).click();
    await expect(dialog).toHaveCount(0);
    await expect(selected).toHaveCount(2);
    expect(requests).toHaveLength(0);

    await topDelete(page).click();
    const response = waitForResponse(page, deletePath);
    await dialog.getByRole('button', {name: '确定', exact: true}).click();
    expect(await (await response).json()).toMatchObject({code: 200, data: true});
    await expect(page.getByText('第 1-10 条，共 10 条', {exact: true})).toBeVisible();
    await expect(rows(page)).toHaveCount(10);
    expect(requests.map(ids => ids.slice().sort())).toEqual([removed.map(record => record.id).sort()]);
    await expect(selected).toHaveCount(0);

    const visitor = await browser.newContext({baseURL});
    try {
        for (const {id} of removed) {
            const response = await visitor.request.post('/api/release/getReleaseData', {data: {id}});
            expect(await response.json()).toMatchObject({msg: '发布的项目不存在'});
        }
        const publicPage = await visitor.newPage();
        for (const kept of [first.records[0], unrelated]) {
            await publicPage.goto(releaseUrl(kept.id));
            await expect(publicPage.locator('.datavisool-project-release').getByText(kept.name, {exact: true})).toBeVisible();
        }
    } finally {
        await visitor.close();
    }
});

test('批量删除收到失败响应后保留选择，可直接重试相同记录', async ({page}) => {
    const headers = await login(page);
    const prefix = `批量重试-${randomUUID().slice(0, 8)}`;
    const records = await seedReleases(page.request, headers, [`${prefix}-甲`, `${prefix}-乙`]);
    await page.goto('/home/releaseManagement');
    await search(page, prefix);
    await page.getByRole('button', {name: '全选', exact: true}).click();
    await page.route(`**${deletePath}`, route => route.fulfill({json: {code: 200, msg: '', data: false}}), {times: 1});

    await topDelete(page).click();
    const dialog = page.getByRole('dialog');
    const confirm = dialog.getByRole('button', {name: '确定', exact: true});
    const rejected = waitForResponse(page, deletePath);
    await confirm.click();
    expect(await (await rejected).json()).toMatchObject({data: false});
    await expect(page.getByText('删除失败', {exact: true})).toBeVisible();
    for (const {id} of records) {
        await expect(row(page, id).getByRole('button', {name: '选择项目', pressed: true})).toBeVisible();
    }
    await expect(confirm).toBeEnabled();

    const retried = waitForResponse(page, deletePath);
    await confirm.click();
    const result = await retried;
    expect(await result.json()).toMatchObject({code: 200, data: true});
    expect(result.request().postDataJSON().slice().sort()).toEqual(records.map(record => record.id).sort());
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('暂无发布项目', {exact: true})).toBeVisible();
});

test('发布状态写入期间禁止重复切换，失败可重试，响应丢失后按服务端状态恢复', async ({page, browser, baseURL}) => {
    const headers = await login(page);
    const [record] = await seedReleases(page.request, headers, [`状态重试-${randomUUID().slice(0, 8)}`]);
    await page.goto('/home/releaseManagement');
    await search(page, record.name);
    const state = row(page, record.id).getByRole('switch');
    await expect(state).toBeChecked();

    const visitor = await browser.newContext({baseURL});
    try {
        let allowReply: () => void = () => {};
        const held = new Promise<void>(resolve => { allowReply = resolve; });
        await page.route(`**${updatePath}`, async route => {
            await held;
            await route.fulfill({json: {code: 200, msg: '', data: false}});
        }, {times: 1});
        const sent = page.waitForRequest(request => new URL(request.url()).pathname === updatePath);
        const rejected = waitForResponse(page, updatePath);
        try {
            await state.click();
            expect((await sent).postDataJSON()).toMatchObject({id: record.id, state: 0});
            await expect.soft(state).toBeDisabled({timeout: 2500});
            await expect.soft(state).toBeChecked({timeout: 2500});
        } finally {
            allowReply();
        }
        expect(await (await rejected).json()).toMatchObject({data: false});
        await expect(page.getByText('操作失败', {exact: true})).toBeVisible();
        await expect(state).toBeChecked();
        await expect(state).toBeEnabled();

        const publicPage = await visitor.newPage();
        await publicPage.goto(releaseUrl(record.id));
        const snapshot = publicPage.locator('.datavisool-project-release').getByText(record.name, {exact: true});
        await expect(snapshot).toBeVisible();

        const retry = waitForResponse(page, updatePath);
        await state.click();
        const response = await retry;
        expect(response.request().postDataJSON()).toMatchObject({id: record.id, state: 0});
        expect(await response.json()).toMatchObject({code: 200, data: true});
        await expect(state).not.toBeChecked();
        const denied = waitForResponse(publicPage, '/api/release/getReleaseData');
        await publicPage.reload();
        expect(await (await denied).json()).toMatchObject({msg: '发布已停用'});
        await expect(snapshot).toHaveCount(0);
        await search(page, record.name);
        await expect(state).not.toBeChecked();

        await page.route(`**${updatePath}`, async route => {
            const committed = await route.fetch();
            expect(await committed.json()).toMatchObject({code: 200, data: true});
            await route.abort('failed');
        }, {times: 1});
        const reread = waitForResponse(page, listPath);
        await state.click();
        expect((await reread).request().postDataJSON().searchValue).toBe(record.name);
        await expect(state).toBeChecked();
        await publicPage.reload();
        await expect(snapshot).toBeVisible();
    } finally {
        await visitor.close();
    }
});

test('编辑发布取消后保留原值，保存被拒后保留草稿，重试只更新填写的发布信息', async ({page, playwright, baseURL}) => {
    const headers = await login(page);
    const prefix = `编辑发布-${randomUUID().slice(0, 8)}`;
    const [record] = await seedReleases(page.request, headers, [`${prefix}-原名称`]);
    await page.goto('/home/releaseManagement');
    await search(page, prefix);
    const entry = row(page, record.id);
    const edit = entry.getByRole('button', {name: '编辑', exact: true});
    const dialog = page.getByRole('dialog');
    const name = dialog.getByLabel('名称', {exact: true}).locator('input');
    const save = dialog.getByRole('button', {name: '更新', exact: true});
    await edit.click();
    await name.fill(`${prefix}-取消草稿`);
    await dialog.getByRole('button', {name: '取消', exact: true}).click();
    await expect.soft(entry.getByRole('heading', {name: record.name, exact: true})).toBeVisible({timeout: 2500});

    await edit.click();
    await expect.soft(name).toHaveValue(record.name, {timeout: 2500});
    const renamed = `${prefix}-已修改`;
    await name.fill(renamed);
    await dialog.getByPlaceholder('填写数字。单位：天').fill('7');
    await page.route(`**${updatePath}`, route => route.fulfill({json: {code: 200, msg: '', data: false}}), {times: 1});
    const rejected = waitForResponse(page, updatePath);
    await save.click();
    expect(await (await rejected).json()).toMatchObject({data: false});
    await expect(page.getByText('保存失败', {exact: true})).toBeVisible();
    await expect(name).toHaveValue(renamed);
    await expect(entry.getByRole('heading', {name: record.name, exact: true})).toBeVisible();

    const retried = waitForResponse(page, updatePath);
    await save.click();
    const response = await retried;
    expect(response.request().postDataJSON()).toEqual({id: record.id, name: renamed, expirationDate: 7, encrypt: false});
    expect(await response.json()).toMatchObject({code: 200, data: true});
    await expect(dialog).toHaveCount(0);
    await expect(entry.getByRole('heading', {name: renamed, exact: true})).toBeVisible();
    await expect(entry.getByText(/^7\s*天$/)).toBeVisible();
    await expect(page.getByPlaceholder('搜索已发布项目')).toHaveValue(prefix);

    const visitor = await playwright.request.newContext({baseURL});
    try {
        const finished = await visitor.post('/api/release/getReleaseData', {data: {id: record.id}});
        expect(await finished.json()).toMatchObject({code: 200, data: {name: renamed}});
    } finally {
        await visitor.dispose();
    }
});

test('加密发布只修改名称和有效期时保留原密码与原链接', async ({page, browser, baseURL}) => {
    const {id: projectId, headers} = await editor(page);
    const project = await page.request.get(`/api/project/getProjectInfo/${projectId}`, {headers});
    const {data: {name}} = await project.json();
    const password = 'Fixture-Existing-Password-49';
    await page.getByRole('button', {name: '添加基础文本'}).click();
    const id = await publishProject(page, {password});
    await page.goto('/home/releaseManagement');
    await search(page, name);
    const entry = row(page, id);
    await entry.getByRole('button', {name: '编辑', exact: true}).click();
    const dialog = page.getByRole('dialog');
    const renamed = `${name}-修改`;
    await dialog.getByLabel('名称', {exact: true}).locator('input').fill(renamed);
    await dialog.getByPlaceholder('填写数字。单位：天').fill('3');
    await expect(dialog.locator('input[type="password"]')).toHaveValue('');
    const writes: unknown[] = [];
    page.on('request', request => {
        if (new URL(request.url()).pathname === updatePath) writes.push(request.postDataJSON());
    });
    await dialog.getByRole('button', {name: '更新', exact: true}).click();
    await expect.soft(page.getByText('请输入密码！', {exact: true})).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
    expect(writes).toEqual([{id, name: renamed, expirationDate: 3, encrypt: true}]);
    await expect(entry.getByRole('heading', {name: renamed, exact: true})).toBeVisible();
    await expect(entry.getByText('已加密', {exact: true})).toBeVisible();

    const visitor = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const publicPage = await visitor.newPage();
        await publicPage.goto(releaseUrl(id));
        await publicPage.getByPlaceholder('请修输入密码').fill(password);
        await publicPage.getByRole('button', {name: '确认', exact: true}).click();
        await expect(publicPage.locator('.datavisool-project-release .base-text-component')).toBeVisible();
    } finally {
        await visitor.close();
    }
});
