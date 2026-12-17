/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Locator, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {login, setup} from './editor-dock/support';

setup();

function apiRecord(page: Page, name: string) {
    return page.locator('main article').filter({has: page.getByRole('heading', {name, exact: true})});
}

async function openCreateDialog(page: Page) {
    await page.locator('.home-content header').getByRole('button', {name: '新建API', exact: true}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', {name: '新建 API'})).toBeVisible();
    return dialog;
}

async function enterJson(editor: Locator, value: string) {
    await editor.click();
    await editor.page().keyboard.press('ControlOrMeta+a');
    await editor.page().keyboard.insertText(value);
}

test('公共 API 试请求、创建、编辑、复制和删除后，刷新仍显示实际记录', async ({page, browserName, context}) => {
    const headers = await login(page);
    const name = `API 生命周期 ${randomUUID()}`;
    const renamed = `${name} 修改`;
    const externalPath = '/__fixture/api-management/ping';
    // Only the external data provider is simulated. All management requests use the real server.
    await page.route(url => url.pathname === externalPath, route => route.fulfill({json: {reading: 'fixture-024'}}));
    await page.goto('/home/api');

    const dialog = await openCreateDialog(page);
    await dialog.getByRole('button', {name: '测试', exact: true}).click();
    await expect(page.getByText('请输入URL', {exact: true})).toBeVisible();
    await dialog.getByPlaceholder('请输入 API 名称').fill(name);
    const url = new URL(externalPath, page.url()).href;
    await dialog.getByPlaceholder('请输入完整的请求 URL').fill(url);
    await expect(dialog.getByRole('combobox')).toHaveText('GET');
    await dialog.getByRole('combobox').click();
    await page.getByRole('option', {name: 'POST', exact: true}).click();
    const editor = dialog.getByRole('tabpanel').locator('.CodeMirror');
    const paramsTab = dialog.getByRole('tab', {name: '请求参数'});
    const headersTab = dialog.getByRole('tab', {name: '请求头'});
    const resultTab = dialog.getByRole('tab', {name: '测试结果'});
    const requestHeaders = JSON.stringify({'X-E2E-Reading': 'probe'});
    const params = JSON.stringify({scope: 'water usage'});
    await expect(paramsTab).toHaveAttribute('aria-selected', 'true');
    await enterJson(editor, params);
    await headersTab.click();
    await enterJson(editor, requestHeaders);
    await paramsTab.click();
    await expect(editor).toContainText('water usage');

    const probe = page.waitForRequest(request => new URL(request.url()).pathname === externalPath);
    await dialog.getByRole('button', {name: '测试', exact: true}).click();
    const sent = await probe;
    expect(sent.method()).toBe('POST');
    expect(sent.postDataJSON()).toEqual({scope: 'water usage'});
    expect(await sent.headerValue('x-e2e-reading')).toBe('probe');
    await expect(resultTab).toHaveAttribute('aria-selected', 'true');
    await expect(editor).toContainText('fixture-024');
    await expect(dialog.locator('.datavisool-code-editor')).toHaveAttribute('data-readonly', 'true');

    const creation = page.waitForResponse(response => new URL(response.url()).pathname === '/api/commonApi/create');
    await dialog.getByRole('button', {name: '创建', exact: true}).click();
    expect(await (await creation).json()).toMatchObject({code: 200, data: expect.anything()});
    await expect(dialog).toHaveCount(0);

    const search = page.getByPlaceholder('搜索公共API');
    const searchRecords = async () => {
        await search.fill(name);
        await search.press('Enter');
    };
    await page.reload();
    await searchRecords();
    const original = apiRecord(page, name);
    await expect(original).toContainText(url);
    await expect(original.getByText('POST', {exact: true})).toBeVisible();
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await original.getByRole('button', {name: '复制URL'}).click();
    await expect(page.getByText('复制成功', {exact: true})).toBeVisible();
    if (browserName === 'chromium') await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(url);

    await original.getByRole('button', {name: '编辑', exact: true}).click();
    await expect(dialog.getByPlaceholder('请输入 API 名称')).toHaveValue(name);
    await expect(dialog.getByPlaceholder('请输入完整的请求 URL')).toHaveValue(url);
    await expect(editor).toContainText('water usage');
    await headersTab.click();
    await expect(editor).toContainText('X-E2E-Reading');
    await resultTab.click();
    await expect(editor).toContainText('未测试');
    await dialog.getByPlaceholder('请输入 API 名称').fill(`${name} 取消修改`);
    await dialog.getByRole('button', {name: '取消', exact: true}).click();
    await expect(original).toBeVisible();

    await original.getByRole('button', {name: '编辑', exact: true}).click();
    await expect(dialog.getByPlaceholder('请输入 API 名称')).toHaveValue(name);
    await dialog.getByPlaceholder('请输入 API 名称').fill(renamed);
    const update = page.waitForResponse(response => new URL(response.url()).pathname === '/api/commonApi/update');
    await dialog.getByRole('button', {name: '保存', exact: true}).click();
    const saved = await update;
    expect(await saved.json()).toMatchObject({code: 200, data: true});
    const id: string = saved.request().postDataJSON().id;
    expect(id).toBeTruthy();
    const persisted = await page.request.get(`/api/commonApi/getCommonApi/${id}`, {headers});
    expect(await persisted.json()).toMatchObject({code: 200, data: {name: renamed, method: 'POST', url, params, headers: requestHeaders}});

    const updated = apiRecord(page, renamed);
    await updated.getByRole('button', {name: '复制', exact: true}).click();
    const copy = page.waitForResponse(response => new URL(response.url()).pathname === `/api/commonApi/copy/${id}`);
    await dialog.getByRole('button', {name: '确定', exact: true}).click();
    expect(await (await copy).json()).toMatchObject({code: 200, data: true});
    const duplicate = apiRecord(page, `${renamed}（副本）`);
    await expect(duplicate).toContainText(url);
    await expect(duplicate.getByText('POST', {exact: true})).toBeVisible();

    await updated.getByRole('button', {name: '删除', exact: true}).click();
    await dialog.getByRole('button', {name: '取消', exact: true}).click();
    await page.reload();
    await searchRecords();
    await expect(updated).toBeVisible();
    await expect(duplicate).toBeVisible();

    await updated.getByRole('button', {name: '删除', exact: true}).click();
    const removed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/commonApi/batchDel');
    await dialog.getByRole('button', {name: '确定', exact: true}).click();
    const deletion = await removed;
    expect(deletion.request().postDataJSON()).toEqual([id]);
    expect(await deletion.json()).toMatchObject({code: 200, data: true});
    await page.reload();
    await searchRecords();
    await expect(duplicate).toBeVisible();
    await expect(updated).toHaveCount(0);
});

test('修改请求后清空测试结果，旧请求迟到不会覆盖新结果', async ({page}) => {
    await login(page);
    await page.goto('/home/api');
    const dialog = await openCreateDialog(page);
    const url = dialog.getByLabel('请求地址');
    const run = dialog.getByRole('button', {name: '测试', exact: true});
    const panel = dialog.getByRole('tabpanel');
    const slow = new URL('/__fixture/api-management/slow', page.url()).href;
    const fast = new URL('/__fixture/api-management/fast', page.url()).href;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route(slow, async route => {
        await pending;
        await route.fulfill({json: {reading: 'old-value'}});
    });
    await page.route(fast, route => route.fulfill({json: {reading: 'new-value'}}));

    await url.fill(slow);
    const started = page.waitForRequest(slow);
    await run.click();
    expect((await started).method()).toBe('GET');
    await expect(run).toBeDisabled();
    await expect(panel).toContainText('测试中…');
    await url.fill(fast);
    await expect(panel).toContainText('未测试');
    await run.click();
    await expect(panel).toContainText('new-value');
    const finished = page.waitForResponse(slow);
    release();
    await (await finished).finished();
    await dialog.getByRole('tab', {name: '请求参数'}).click();
    await dialog.getByRole('tab', {name: '测试结果'}).click();
    await expect(panel).toContainText('new-value');

    await dialog.getByRole('tab', {name: '请求头'}).click();
    await enterJson(panel.locator('.CodeMirror'), '{"Accept":"application/json"}');
    await dialog.getByRole('tab', {name: '测试结果'}).click();
    await expect(panel).toContainText('未测试');
});

test('批量删除只删除当前选中的公共 API，取消确认保留选中记录', async ({page}) => {
    const headers = await login(page);
    const prefix = `批量-${randomUUID()}`;
    const names = [`${prefix} 甲`, `${prefix} 乙`, `${prefix} 丙`];
    for (const name of names) {
        const response = await page.request.post('/api/commonApi/create', {
            headers, data: {name, method: 'GET', url: 'https://example.test/records'},
        });
        expect(await response.json()).toMatchObject({code: 200, data: expect.anything()});
    }
    await page.goto('/home/api');
    const search = page.getByPlaceholder('搜索公共API');
    await search.fill(prefix);
    await search.press('Enter');

    const [first, second, kept] = names.map(name => apiRecord(page, name));
    const firstChoice = first.getByRole('button', {name: '选择 API'});
    const secondChoice = second.getByRole('button', {name: '选择 API'});
    await firstChoice.click();
    await secondChoice.click();
    await expect(kept.getByRole('button', {name: '选择 API'})).toHaveAttribute('aria-pressed', 'false');
    const batchButton = page.locator('.home-content header').getByRole('button', {name: '删除', exact: true});
    const dialog = page.getByRole('dialog');
    await batchButton.click();
    await dialog.getByRole('button', {name: '取消', exact: true}).click();
    await expect(firstChoice).toHaveAttribute('aria-pressed', 'true');
    await expect(secondChoice).toHaveAttribute('aria-pressed', 'true');

    await batchButton.click();
    const deleted = page.waitForResponse(response => new URL(response.url()).pathname === '/api/commonApi/batchDel');
    await dialog.getByRole('button', {name: '确定', exact: true}).click();
    const response = await deleted;
    expect(new Set(response.request().postDataJSON()).size).toBe(2);
    expect(await response.json()).toMatchObject({code: 200, data: true});

    await page.reload();
    await search.fill(prefix);
    await search.press('Enter');
    await expect(kept).toBeVisible();
    await expect(first).toHaveCount(0);
    await expect(second).toHaveCount(0);
    const records = await page.request.post('/api/commonApi/pageList', {headers, data: {searchValue: prefix}});
    expect(await records.json()).toMatchObject({code: 200, data: {total: 1, records: [{name: names[2]}]}});
});
