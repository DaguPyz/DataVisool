/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {editor, isolatedMysqlQuery, layers, open, openComponentInspector, publishProject, releaseUrl, renderedLayer, save, setup} from './editor-dock/support';
import {projectJson, responseData, storeCanvas, transferCanvas, transferText} from './fixtures/project-transfer';

setup();

const releasedCanvas = '.datavisool-project-release';

function screenReference(id: string, target: string) {
    return {id, type: 'ScreenReference', name: id, style: {screenId: target}};
}

async function createReferenceProject(page: Page, headers: Record<string, string>, canvas: ReturnType<typeof transferCanvas>) {
    const name = `发布引用测试-${randomUUID()}`;
    const id = String(await responseData<string>(await page.request.post('/api/project/create', {
        headers, data: {name, dataJson: JSON.stringify(canvas)},
    })));
    expect(id).toMatch(/^\d+$/);
    return {id, name};
}

function observeReleaseRequests(page: Page) {
    const ids = new Set<string>();
    page.on('request', request => {
        if (new URL(request.url()).pathname === '/api/release/getReleaseData') {
            ids.add(String(request.postDataJSON().id));
        }
    });
    return ids;
}

async function openReleaseManagement(page: Page, projectId: string, headers: Record<string, string>) {
    const response = await page.request.get(`/api/project/getProjectInfo/${projectId}`, {headers});
    const body = await response.json();
    expect(body).toMatchObject({code: 200, data: {name: expect.any(String)}});
    await page.goto('/home/releaseManagement');
    const search = page.getByPlaceholder('搜索已发布项目');
    const listed = page.waitForResponse(result => new URL(result.url()).pathname === '/api/release/pageList'
        && result.request().postDataJSON()?.searchValue === body.data.name);
    await search.fill(body.data.name);
    await search.press('Enter');
    expect(await (await listed).json()).toMatchObject({code: 200});
}

function releaseRecord(page: Page, id: string) {
    return page.locator('article').filter({has: page.locator(`#release-status-${id}`)});
}

async function expectDeniedRelease(page: Page, id: string, reason: string) {
    const attempt = page.waitForResponse(response => new URL(response.url()).pathname === '/api/release/getReleaseData');
    await page.goto(releaseUrl(id));
    const body = await (await attempt).json();
    expect(body.code).not.toBe(200);
    expect(body.msg).toContain(reason);
    expect(body.data).toBeFalsy();
    await expect(page.locator('.datavisool-project-release')).toHaveCount(0);
}

test('主项目保存后预览，从子项目发起发布并通过密码访问主画布', async ({page, browser, baseURL}) => {
    const {id, headers} = await editor(page);
    const toolbar = page.getByRole('toolbar', {name: '画布工具'});
    await toolbar.getByRole('button', {name: '添加基础文本'}).click();
    await expect(page.locator('#designer-ds-content .base-text-component')).toBeVisible();

    const previewOpened = page.waitForEvent('popup');
    await page.getByRole('button', {name: '预览项目'}).click();
    const preview = await previewOpened;
    await preview.waitForURL(url => url.pathname === '/preview' && url.searchParams.get('id') === id);
    await expect(preview.locator('.datavisool-project-view .base-text-component')).toBeVisible();
    await preview.close();

    const childResponse = await page.request.post('/api/project/createSubProject', {
        headers, data: {pid: id, name: '当前编辑的子项目', dataJson: '{}'},
    });
    const childBody = await childResponse.json();
    expect(childBody.code).toBe(200);
    await open(page, '子项目');
    await page.locator('.sub-project-item').filter({hasText: '当前编辑的子项目'}).click();
    await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.currentManager?.id)).toBe(String(childBody.data));
    await toolbar.getByRole('button', {name: '添加基础色块'}).click();
    await expect.poll(async () => (await layers(page)).length).toBe(1);

    await page.getByRole('button', {name: '发布项目', exact: true}).click();
    const dialog = page.locator('.datavisool-header-release-config-dialog');
    await dialog.getByRole('switch').click();
    const password = 'Fixture-Release-42';
    await dialog.getByPlaceholder('请输入访问密码').fill(password);
    const released = page.waitForResponse(response => new URL(response.url()).pathname === '/api/release/release');
    await dialog.getByRole('button', {name: '发布项目', exact: true}).click();
    const response = await released;
    expect(response.request().postDataJSON()).toMatchObject({projectId: id});
    const body = await response.json();
    expect(body.code).toBe(200);
    expect(body.data).toBeTruthy();
    await expect(dialog.getByRole('button', {name: '查看发布'})).toBeVisible();

    const visitor = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const release = await visitor.newPage();
        await release.goto(`/release/${Buffer.from(String(body.data)).toString('base64')}`);
        const releaseCanvas = release.locator('.datavisool-project-release');
        await expect(release.getByText('密码校验', {exact: true})).toBeVisible();
        await expect(releaseCanvas).toHaveCount(0);
        const passwordInput = release.getByPlaceholder('请修输入密码');
        const confirm = release.getByRole('button', {name: '确认', exact: true});
        await passwordInput.fill('Fixture-Wrong-42');
        const denied = release.waitForResponse(response => new URL(response.url()).pathname === '/api/release/getReleaseData');
        await confirm.click();
        expect((await (await denied).json()).data).toBeFalsy();
        await expect(confirm).toBeVisible();
        await expect(releaseCanvas).toHaveCount(0);

        await passwordInput.fill(password);
        await confirm.click();
        await expect(releaseCanvas.locator('.base-text-component')).toBeVisible();
        await expect(confirm).toHaveCount(0);
    } finally {
        await visitor.close();
    }
});

test('在发布管理停用、重新启用和删除后，访客使用原链接看到对应结果', async ({page, browser, baseURL}) => {
    const {id: projectId, headers} = await editor(page);
    await page.getByRole('button', {name: '添加基础文本'}).click();
    const id = await publishProject(page);
    await openReleaseManagement(page, projectId, headers);
    const record = releaseRecord(page, id);
    const state = record.getByRole('switch');
    await expect(state).toBeChecked();

    const visitor = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const release = await visitor.newPage();
        const text = release.locator('.datavisool-project-release .base-text-component');
        await release.goto(releaseUrl(id));
        await expect(text).toBeVisible();

        for (const enabled of [false, true]) {
            const changed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/release/update');
            await state.click();
            const response = await changed;
            expect(response.request().postDataJSON()).toMatchObject({id, state: enabled ? 1 : 0});
            expect(await response.json()).toMatchObject({code: 200, data: true});
            await openReleaseManagement(page, projectId, headers);
            await expect(state).toBeChecked({checked: enabled});
            if (!enabled) {
                await expectDeniedRelease(release, id, '发布已停用');
            } else {
                await release.goto(releaseUrl(id));
                await expect(text).toBeVisible();
            }
        }

        await record.getByRole('button', {name: '删除', exact: true}).click();
        const removed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/release/batchDel');
        await page.getByRole('dialog').getByRole('button', {name: '确定', exact: true}).click();
        expect(await (await removed).json()).toMatchObject({code: 200, data: true});
        await expect(record).toHaveCount(0);
        const releaseInfo = release.waitForResponse(response => new URL(response.url()).pathname === `/api/release/getReleaseInfo/${id}`);
        await release.goto(releaseUrl(id));
        expect((await (await releaseInfo).json()).data).toBeNull();
        await expect(text).toHaveCount(0);
        const removedData = await release.request.post('/api/release/getReleaseData', {data: {id}});
        expect(await removedData.json()).toMatchObject({msg: '发布的项目不存在'});
    } finally {
        await visitor.close();
    }
});

test('已过期的发布禁止访问，在管理页延长有效期后原链接恢复', async ({page, browser, baseURL}) => {
    const query = isolatedMysqlQuery();
    test.skip(!query, '需要本机隔离测试库的 SQL 连接来设置发布记录时间');
    if (!query) return;

    const {id: projectId, headers} = await editor(page);
    await page.getByRole('button', {name: '添加基础文本'}).click();
    const id = await publishProject(page, {expirationDays: 1});
    // Change the time of this one fixture so the real server performs the expiry check immediately.
    query(`UPDATE project_release SET update_time = NOW() - INTERVAL 2 DAY WHERE id = ${id}`);

    const visitor = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const release = await visitor.newPage();
        await expectDeniedRelease(release, id, '发布已超过有效期');
        await openReleaseManagement(page, projectId, headers);
        const record = releaseRecord(page, id);
        await record.getByRole('button', {name: '编辑', exact: true}).click();
        const dialog = page.getByRole('dialog').filter({hasText: '编辑项目发布'});
        await dialog.getByPlaceholder('填写数字。单位：天').fill('5');
        const updated = page.waitForResponse(response => new URL(response.url()).pathname === '/api/release/update');
        await dialog.getByRole('button', {name: '更新', exact: true}).click();
        expect(await (await updated).json()).toMatchObject({code: 200, data: true});
        await expect(dialog).toHaveCount(0);
        await expect(record.getByText(/^5\s*天$/)).toBeVisible();

        await release.goto(releaseUrl(id));
        await expect(release.locator('.datavisool-project-release .base-text-component')).toBeVisible();
    } finally {
        await visitor.close();
    }
});

test('覆盖发布更新原链接，增量发布保留原快照并为新内容生成新链接', async ({page, browser, baseURL}) => {
    await editor(page);
    const toolbar = page.getByRole('toolbar', {name: '画布工具'});
    await toolbar.getByRole('button', {name: '添加基础文本'}).click();
    const original = await publishProject(page);

    const visitor = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const release = await visitor.newPage();
        const canvas = release.locator('.datavisool-project-release');
        await release.goto(releaseUrl(original));
        await expect(canvas.locator('.base-text-component')).toHaveCount(1);

        await toolbar.getByRole('button', {name: '添加基础文本'}).click();
        expect(await publishProject(page)).toBe(original);
        await release.goto(releaseUrl(original));
        await expect(canvas.locator('.base-text-component')).toHaveCount(2);

        await toolbar.getByRole('button', {name: '添加基础文本'}).click();
        const incremented = await publishProject(page, {increment: true});
        expect(incremented).not.toBe(original);
        await release.goto(releaseUrl(incremented));
        await expect(canvas.locator('.base-text-component')).toHaveCount(3);
        await release.goto(releaseUrl(original));
        await expect(canvas.locator('.base-text-component')).toHaveCount(2);
    } finally {
        await visitor.close();
    }
});

test('覆盖发布保留原链接并加入多级引用，更换引用后增量发布保留各版本的画布', async ({page, browser, baseURL}) => {
    const main = await editor(page);
    const originalText = '独立发布的原始读数';
    const changedText = '修改后保存的读数';
    const replacementText = '改绑后的新目标';
    const leaf = await createReferenceProject(page, main.headers, transferCanvas([transferText('leaf-text', originalText)]));
    const branch = await createReferenceProject(page, main.headers, transferCanvas([screenReference('nested-reference', leaf.id)]));
    const replacement = await createReferenceProject(page, main.headers, transferCanvas([transferText('new-text', replacementText)]));
    await page.goto(`/designer?id=${leaf.id}`);
    await expect(page.locator('#designer-ds-content').getByText(originalText, {exact: true})).toBeVisible();
    const standalone = await publishProject(page);

    await page.goto(`/designer?id=${main.id}`);
    const title = transferText('main-title', '组合发布的主画布');
    await storeCanvas(page, main, [title]);
    const original = await publishProject(page);
    const visitor = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const view = await visitor.newPage();
        const requested = observeReleaseRequests(view);
        const canvas = view.locator(releasedCanvas);
        await view.goto(releaseUrl(original));
        await expect(canvas.getByText(title.name, {exact: true})).toBeVisible();
        expect([...requested]).toEqual([original]);

        await storeCanvas(page, main, [title, screenReference('branch-reference', branch.id), screenReference('direct-reference', leaf.id)]);
        const editorCanvas = '#designer-ds-content';
        await expect(renderedLayer(page, editorCanvas, 'nested-reference').getByText(originalText, {exact: true})).toBeVisible();
        expect(await publishProject(page)).toBe(original);
        requested.clear();
        await view.reload();
        const nested = renderedLayer(view, releasedCanvas, 'nested-reference');
        const direct = renderedLayer(view, releasedCanvas, 'direct-reference');
        await expect(nested.getByText(originalText, {exact: true})).toBeVisible();
        await expect(direct.getByText(originalText, {exact: true})).toBeVisible();
        expect(requested.size).toBe(3);
        for (const id of [main.id, branch.id, leaf.id, standalone]) expect(requested.has(id)).toBe(false);
        const originalRequests = new Set(requested);

        expect(await responseData<boolean>(await page.request.post('/api/project/update', {
            headers: main.headers, data: {id: leaf.id, dataJson: JSON.stringify(transferCanvas([transferText('leaf-text', changedText)]))},
        }))).toBe(true);
        const inspector = await openComponentInspector(page, 'direct-reference', '样式');
        await inspector.getByRole('combobox').click();
        const search = page.waitForResponse(response => {
            const url = new URL(response.url());
            return url.pathname === '/api/project/quickSearch' && url.searchParams.get('search') === replacement.name;
        }, {timeout: 10_000});
        await page.locator('.datavisool-select-search').fill(replacement.name);
        expect(await responseData(await search)).toEqual(expect.arrayContaining([expect.objectContaining(replacement)]));
        await page.getByRole('option', {name: replacement.name, exact: true}).click({timeout: 5_000});
        await expect(renderedLayer(page, editorCanvas, 'direct-reference').getByText(replacementText, {exact: true})).toBeVisible();
        await save(page);
        const persisted = JSON.parse(await projectJson(page, main.id, main.headers));
        expect(persisted.layerManager.elemConfigs['direct-reference'].style.screenId).toBe(replacement.id);

        const increment = await publishProject(page, {increment: true});
        expect(increment).not.toBe(original);
        requested.clear();
        await view.goto(releaseUrl(increment));
        await expect(nested.getByText(changedText, {exact: true})).toBeVisible();
        await expect(direct.getByText(replacementText, {exact: true})).toBeVisible();
        expect(requested.size).toBe(4);
        for (const id of requested) expect(originalRequests.has(id)).toBe(false);

        await view.goto(releaseUrl(original));
        await expect(nested.getByText(originalText, {exact: true})).toBeVisible();
        await expect(direct.getByText(originalText, {exact: true})).toBeVisible();
        await view.goto(releaseUrl(standalone));
        await expect(canvas.getByText(originalText, {exact: true})).toBeVisible();
    } finally {
        await visitor.close();
    }
});

test('组合发布续期后主画布和引用画布同时恢复，删除该版本不影响另一份快照', async ({page, browser, baseURL}) => {
    const query = isolatedMysqlQuery();
    test.skip(!query, '需要本机隔离测试库的 SQL 连接来设置发布记录时间');
    if (!query) return;

    const main = await editor(page);
    const childText = '引用画布的实时显示内容';
    const child = await createReferenceProject(page, main.headers, transferCanvas([transferText('child-text', childText)]));
    const title = transferText('main-title', '可续期的组合发布');
    await storeCanvas(page, main, [title, screenReference('embedded-screen', child.id)]);
    const permanent = await publishProject(page);
    const expiring = await publishProject(page, {increment: true, expirationDays: 1});
    expect(expiring).not.toBe(permanent);

    const visitor = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const view = await visitor.newPage();
        const requested = observeReleaseRequests(view);
        const mainText = view.locator(releasedCanvas).getByText(title.name, {exact: true});
        const embedded = renderedLayer(view, releasedCanvas, 'embedded-screen').getByText(childText, {exact: true});
        await view.goto(releaseUrl(expiring));
        await expect(mainText).toBeVisible();
        await expect(embedded).toBeVisible();
        expect(requested.size).toBe(2);
        const [childRelease] = [...requested].filter(id => id !== expiring);
        expect(childRelease).toMatch(/^\d+$/);
        query(`UPDATE project_release SET update_time = NOW() - INTERVAL 2 DAY WHERE id IN (${expiring}, ${childRelease})`);
        await expectDeniedRelease(view, expiring, '发布已超过有效期');

        await openReleaseManagement(page, main.id, main.headers);
        const record = releaseRecord(page, expiring);
        await record.getByRole('button', {name: '编辑', exact: true}).click();
        const dialog = page.getByRole('dialog').filter({hasText: '编辑项目发布'});
        await dialog.getByPlaceholder('填写数字。单位：天').fill('5');
        const updated = page.waitForResponse(response => new URL(response.url()).pathname === '/api/release/update');
        await dialog.getByRole('button', {name: '更新', exact: true}).click();
        expect(await (await updated).json()).toMatchObject({code: 200, data: true});
        await expect(dialog).toHaveCount(0);

        requested.clear();
        const childData = view.waitForResponse(response => new URL(response.url()).pathname === '/api/release/getReleaseData'
            && String(response.request().postDataJSON().id) === childRelease, {timeout: 10_000});
        await view.reload();
        await expect(mainText).toBeVisible();
        expect(await (await childData).json()).toMatchObject({code: 200});
        await expect(embedded).toBeVisible();
        expect(requested).toEqual(new Set([expiring, childRelease]));

        await record.getByRole('button', {name: '删除', exact: true}).click();
        const deleted = page.waitForResponse(response => new URL(response.url()).pathname === '/api/release/batchDel');
        await page.getByRole('dialog').getByRole('button', {name: '确定', exact: true}).click();
        expect(await (await deleted).json()).toMatchObject({code: 200, data: true});
        await expect(record).toHaveCount(0);
        await expect(releaseRecord(page, permanent)).toBeVisible();
        const removed = view.waitForResponse(response => new URL(response.url()).pathname === `/api/release/getReleaseInfo/${expiring}`);
        await view.reload();
        expect(await (await removed).json()).toMatchObject({code: 200, data: null});
        await expect(mainText).toHaveCount(0);
        await view.goto(releaseUrl(permanent));
        await expect(mainText).toBeVisible();
        await expect(embedded).toBeVisible();
    } finally {
        await visitor.close();
    }
});

test('在发布管理更换访问密码后，原链接拒绝旧密码并接受新密码', async ({page, browser, baseURL}) => {
    const {id: projectId, headers} = await editor(page);
    await open(page, '添加基础文本');
    const original = 'Release-First-Test-49';
    const replacement = 'Release-Second-Test-51';
    const id = await publishProject(page, {password: original});
    const context = await browser.newContext({baseURL, locale: 'zh-CN'});
    try {
        const release = await context.newPage();
        const canvas = release.locator('.datavisool-project-release');
        const input = release.getByPlaceholder('请修输入密码');
        const confirm = release.getByRole('button', {name: '确认', exact: true});
        await release.goto(releaseUrl(id));
        await input.fill(original);
        await confirm.click();
        await expect(canvas.locator('.base-text-component')).toBeVisible();

        await openReleaseManagement(page, projectId, headers);
        await releaseRecord(page, id).getByRole('button', {name: '编辑', exact: true}).click();
        const dialog = page.getByRole('dialog').filter({hasText: '编辑项目发布'});
        await dialog.locator('input[type="password"]').fill(replacement);
        const updated = page.waitForResponse(response => new URL(response.url()).pathname === '/api/release/update');
        await dialog.getByRole('button', {name: '更新', exact: true}).click();
        const update = await updated;
        expect(await update.json()).toMatchObject({code: 200, data: true});
        expect(update.request().postDataJSON().password).toMatchObject({encryptedData: expect.any(String)});

        await release.reload();
        await input.fill(original);
        const denied = release.waitForResponse(response => new URL(response.url()).pathname === '/api/release/getReleaseData');
        await confirm.click();
        expect((await (await denied).json()).code).not.toBe(200);
        await expect(canvas).toHaveCount(0);
        await expect(confirm).toBeVisible();

        await input.fill(replacement);
        await confirm.click();
        await expect(canvas.locator('.base-text-component')).toBeVisible();
        await expect(confirm).toHaveCount(0);
    } finally {
        await context.close();
    }
});
