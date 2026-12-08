/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';
import {editor, layers, open, openComponentInspector, renderedLayer, save, setup} from './editor-dock/support';

setup();
test.use({viewport: {width: 1440, height: 900}, actionTimeout: 10_000});

const canvas = (page: Page) => page.locator('#designer-ds-content');
const textLayer = (page: Page) => canvas(page).locator('.base-text-component');
const recovery = (page: Page) => page.locator('.restore-local-storage-modal');
const snapshotChoices = (page: Page) => recovery(page).getByRole('group', {name: '选择要恢复的快照'})
    .getByRole('button');
const restore = (page: Page) => recovery(page).getByRole('button', {name: '恢复', exact: true});
const saveFailure = (page: Page) => page.getByRole('button', {name: '保存失败 · 点击重试'});

async function projectMenuAction(page: Page, label: string) {
    await open(page, '更多项目操作');
    await page.getByRole('menuitem', {name: label, exact: true}).click();
}

async function editTextLayer(page: Page, layerId: string) {
    const properties = await openComponentInspector(page, layerId);
    await page.locator('.designer-right .datavisool-config-menu').getByRole('button', {name: '样式', exact: true}).click();
    const content = properties.getByLabel('内容', {exact: true}).getByRole('textbox');
    const text = renderedLayer(page, '#designer-ds-content', layerId);
    return async (value: string) => {
        await content.fill(value);
        await content.press('Tab');
        await expect(text).toHaveText(value);
    };
}

async function addText(page: Page) {
    const previous = new Set((await layers(page)).map(({id}) => id));
    await open(page, '添加基础文本');
    await expect.poll(async () => (await layers(page)).length).toBe(previous.size + 1);
    const layer = (await layers(page)).find(({id}) => !previous.has(id));
    if (!layer) throw new Error('未找到新增的文本图层');
    return editTextLayer(page, layer.id);
}

function observeSnapshotAppend(page: Page, id: string) {
    return page.evaluateHandle(key => {
        const {get, put} = IDBObjectStore.prototype;
        let read = false;
        let committed = false;
        let resume!: () => void;
        const resumeRead = new Promise<void>(resolve => { resume = resolve; });
        const matches = (store: IDBObjectStore, entry: IDBValidKey | IDBKeyRange | undefined) =>
            store.name === 'autosave_store' && store.transaction.db.name === 'AutoSaveDB' && entry === key;

        IDBObjectStore.prototype.get = function (this: IDBObjectStore, query) {
            const request = get.call(this, query);
            if (matches(this, query)) {
                const readonly = this.transaction.mode === 'readonly';
                request.addEventListener('success', event => {
                    read = true;
                    if (readonly) {
                        // Let both tabs receive the completed reads before either legacy append can write.
                        event.stopImmediatePropagation();
                        void resumeRead.then(() => { request.onsuccess?.call(request, event); });
                    }
                }, {once: true});
            }
            return request;
        };
        IDBObjectStore.prototype.put = function (this: IDBObjectStore, value, entry) {
            const request = put.call(this, value, entry);
            if (matches(this, entry)) {
                this.transaction.addEventListener('complete', () => { committed = true; }, {once: true});
            }
            return request;
        };

        return {
            progress: () => ({read, committed}),
            resume,
            close() {
                resume();
                IDBObjectStore.prototype.get = get;
                IDBObjectStore.prototype.put = put;
            },
        };
    }, `DATAVISOOL_${id}`);
}

async function serverText(page: Page, id: string, headers: Record<string, string>) {
    const response = await page.request.get(`/api/project/getProjectData/${id}`, {headers});
    const body = await response.json();
    expect(body.code).toBe(200);
    const data = JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(body.data.dataJson || '{}')) as {
        layerManager?: {elemConfigs?: Record<string, {data?: {value?: unknown}}>};
    } | null;
    return Object.values(data?.layerManager?.elemConfigs ?? {}).map(({data}) => data?.value);
}

async function addSubProject(page: Page, name: string) {
    await open(page, '子项目');
    await page.locator('.sub-project').getByRole('button', {name: '新建子项目', exact: true}).first().click();
    const dialog = page.locator('.new-project-dialog');
    await dialog.getByPlaceholder('请输入项目名称').fill(name);
    const response = page.waitForResponse('**/api/project/createSubProject');
    await dialog.getByRole('button', {name: '创建项目', exact: true}).click();
    const body = await (await response).json();
    expect(body.code).toBe(200);
    const id = String(body.data);
    expect(id).toMatch(/^\d+$/);
    await expect(dialog).toHaveCount(0);
    return id;
}

test('子项目保存断网后从紧急备份恢复，手动保存后服务端可重开', async ({page}) => {
    await page.clock.install();
    const {id, headers} = await editor(page);
    const persistedRoot = '服务器主项目';
    await (await addText(page))(persistedRoot);
    await save(page);
    const subName = '断网恢复子项目';
    const childId = await addSubProject(page, subName);
    const child = page.locator('.sub-project-item').filter({has: page.getByText(subName, {exact: true})});
    await child.click();
    await expect(child).toHaveClass(/sub-project-item-active/);
    await expect(textLayer(page)).toHaveCount(0);

    const editText = await addText(page);
    await editText('提交时的子项目草稿');
    await page.clock.fastForward(5_100);
    const update = '**/api/project/update';
    const sent = page.waitForRequest(update);
    let disconnect!: () => void;
    const networkBreak = new Promise<void>(resolve => { disconnect = resolve; });
    await page.route(update, async route => {
        await networkBreak;
        await route.abort('internetdisconnected');
    }, {times: 1});
    try {
        await projectMenuAction(page, '保存项目');
        const request = await sent;
        expect(request.postDataJSON()).toMatchObject({id: childId});
        const failed = page.waitForEvent('requestfailed', {predicate: candidate => candidate === request});
        await editText('断网前追加的子项目草稿');
        disconnect();
        expect((await failed).failure()).toBeTruthy();
        await expect(saveFailure(page)).toBeVisible();
        await expect.poll(() => page.evaluate(key => localStorage.getItem(key), `PROJECT_ERROR_${id}`),
            {message: '服务端保存因断网失败后应写入紧急备份', timeout: 8_000}).toBe('1');
        expect(await serverText(page, id, headers)).toEqual([persistedRoot]);
        expect(await serverText(page, childId, headers)).toEqual([]);
    } finally {
        disconnect();
    }

    const projectData = `**/api/project/getProjectData/${id}`;
    let allowLoad!: () => void;
    const loadDelay = new Promise<void>(resolve => { allowLoad = resolve; });
    await page.route(projectData, async route => {
        await loadDelay;
        await route.continue();
    }, {times: 1});
    try {
        const started = page.waitForRequest(projectData);
        await page.reload({waitUntil: 'domcontentloaded'});
        await started;
        await page.clock.fastForward(3_100);
        await expect(recovery(page)).toHaveCount(0);
    } finally {
        allowLoad();
    }
    await expect(textLayer(page)).toHaveText(persistedRoot);
    await page.clock.fastForward(2_100);
    await expect(recovery(page).getByText('错误快照恢复', {exact: true})).toBeVisible();
    await expect(snapshotChoices(page)).toHaveCount(1);
    await expect(restore(page)).toBeDisabled();
    await snapshotChoices(page).filter({hasText: '紧急错误备份'}).click();
    await restore(page).click();
    await expect(recovery(page)).toHaveCount(0);
    const recovered = '断网前追加的子项目草稿';
    await expect(textLayer(page)).toHaveText(recovered);
    await expect.poll(() => page.evaluate(key => localStorage.getItem(key), `PROJECT_ERROR_${id}`)).toBeNull();
    expect(await serverText(page, childId, headers)).toEqual([]);

    await save(page);
    expect(await serverText(page, childId, headers)).toEqual([recovered]);
    expect(await serverText(page, id, headers)).toEqual([persistedRoot]);
    await page.reload();
    await expect(textLayer(page)).toHaveText(persistedRoot);
    await open(page, '子项目');
    await child.click();
    await expect(textLayer(page)).toHaveText(recovered);
});

test('定时快照只保留最近十份，取消恢复保持当前草稿，选中旧版本可手动保存', async ({page}) => {
    await page.clock.install();
    const {id, headers} = await editor(page);
    await projectMenuAction(page, '本地自动存储恢复');
    await expect(recovery(page).getByText('暂无本地快照', {exact: true})).toBeVisible();
    await expect(restore(page)).toBeDisabled();
    await recovery(page).getByRole('button', {name: '取消', exact: true}).click();
    await expect(recovery(page)).toHaveCount(0);

    const saved = '服务器上的上次保存';
    const editText = await addText(page);
    await editText(saved);
    await save(page);
    for (let version = 1; version <= 12; version++) {
        await editText(`周期快照版本 ${version}`);
        await page.clock.fastForward(5 * 60 * 1000);
    }
    const current = '尚未进入定时快照的修改';
    await editText(current);
    await projectMenuAction(page, '本地自动存储恢复');
    await expect(snapshotChoices(page)).toHaveCount(10);
    await snapshotChoices(page).first().click();
    await expect(restore(page)).toBeEnabled();
    await recovery(page).getByRole('button', {name: '取消', exact: true}).click();
    await expect(recovery(page)).toHaveCount(0);
    await expect(textLayer(page)).toHaveText(current);
    expect(await serverText(page, id, headers)).toEqual([saved]);

    await projectMenuAction(page, '本地自动存储恢复');
    await expect(snapshotChoices(page)).toHaveCount(10);
    await snapshotChoices(page).last().click();
    await restore(page).click();
    await expect(recovery(page)).toHaveCount(0);
    const oldest = '周期快照版本 3';
    await expect(textLayer(page)).toHaveText(oldest);
    expect(await serverText(page, id, headers)).toEqual([saved]);

    await save(page);
    expect(await serverText(page, id, headers)).toEqual([oldest]);
    await page.reload();
    await expect(textLayer(page)).toHaveText(oldest);
});

test('两个标签页同时自动保存同一项目，两份草稿都可恢复并保留最近十份', async ({page, context}) => {
    await page.clock.install();
    const {id, headers} = await editor(page);
    const persisted = '服务器上的原始版本';
    const editFirst = await addText(page);
    const [{id: layerId}] = await layers(page);
    await editFirst(persisted);
    await save(page);

    for (let version = 1; version <= 9; version++) {
        await editFirst(`并发前的版本 ${version}`);
        await page.clock.fastForward(5 * 60 * 1000);
    }
    await projectMenuAction(page, '本地自动存储恢复');
    await expect(snapshotChoices(page)).toHaveCount(9);
    await recovery(page).getByRole('button', {name: '取消', exact: true}).click();
    await expect(recovery(page)).toHaveCount(0);

    const second = await context.newPage();
    await second.goto(page.url());
    await expect(textLayer(second)).toHaveText(persisted);
    const editSecond = await editTextLayer(second, layerId);
    const firstDraft = '第一个标签页的稿件';
    const secondDraft = '第二个标签页的稿件';
    await editFirst(firstDraft);
    await editSecond(secondDraft);

    const observers = await Promise.all([page, second].map(tab => observeSnapshotAppend(tab, id)));
    try {
        await page.clock.fastForward(5 * 60 * 1000);
        const progress = () => Promise.all(observers.map(observer => observer.evaluate(state => state.progress())));
        await expect.poll(async () => (await progress()).map(value => value.read)).toEqual([true, true]);
        await Promise.all(observers.map(observer => observer.evaluate(state => state.resume())));
        await expect.poll(async () => (await progress()).map(value => value.committed)).toEqual([true, true]);
    } finally {
        await Promise.all(observers.map(async observer => {
            await observer.evaluate(state => state.close());
            await observer.dispose();
        }));
    }
    await second.close();

    const restoreAt = async (index: number) => {
        await projectMenuAction(page, '本地自动存储恢复');
        await expect(snapshotChoices(page)).toHaveCount(10);
        await snapshotChoices(page).nth(index).click();
        await restore(page).click();
        await expect(recovery(page)).toHaveCount(0);
        return textLayer(page).innerText();
    };
    const latest = [await restoreAt(0), await restoreAt(1)];
    expect(latest.sort()).toEqual([firstDraft, secondDraft].sort());
    expect(await restoreAt(9)).toBe('并发前的版本 2');
    expect(await serverText(page, id, headers)).toEqual([persisted]);
});

test('本地快照写入被中止时保留已有备份，下一周期可正常写入', async ({page}) => {
    await page.clock.install();
    const {id} = await editor(page);
    const edit = await addText(page);
    const savedDraft = '写入中止前的备份';
    await edit(savedDraft);
    await page.clock.fastForward(5 * 60 * 1000);
    await projectMenuAction(page, '本地自动存储恢复');
    await expect(snapshotChoices(page)).toHaveCount(1);
    await recovery(page).getByRole('button', {name: '取消', exact: true}).click();
    await expect(recovery(page)).toHaveCount(0);

    await page.evaluate(key => {
        const {put} = IDBObjectStore.prototype;
        IDBObjectStore.prototype.put = function (this: IDBObjectStore, value, entry) {
            const request = put.call(this, value, entry);
            if (this.name === 'autosave_store' && this.transaction.db.name === 'AutoSaveDB' && entry === key) {
                IDBObjectStore.prototype.put = put;
                this.transaction.abort();
            }
            return request;
        };
    }, `DATAVISOOL_${id}`);
    const newDraft = '下一周期可写入的草稿';
    await edit(newDraft);
    const aborted = page.waitForEvent('console', {
        predicate: message => message.type() === 'error' && message.text().includes('写入项目快照失败'),
        timeout: 8_000,
    });
    await page.clock.fastForward(5 * 60 * 1000);
    await aborted;
    await projectMenuAction(page, '本地自动存储恢复');
    await expect(snapshotChoices(page)).toHaveCount(1);
    await recovery(page).getByRole('button', {name: '取消', exact: true}).click();
    await expect(recovery(page)).toHaveCount(0);
    await expect(textLayer(page)).toHaveText(newDraft);

    await page.clock.fastForward(5 * 60 * 1000);
    await projectMenuAction(page, '本地自动存储恢复');
    await expect(snapshotChoices(page)).toHaveCount(2);
    await snapshotChoices(page).last().click();
    await restore(page).click();
    await expect(recovery(page)).toHaveCount(0);
    await expect(textLayer(page)).toHaveText(savedDraft);

    await projectMenuAction(page, '本地自动存储恢复');
    await snapshotChoices(page).first().click();
    await restore(page).click();
    await expect(recovery(page)).toHaveCount(0);
    await expect(textLayer(page)).toHaveText(newDraft);
});

test('IndexedDB 不可用时仍能从兼容存储恢复定时草稿', async ({page}) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'indexedDB', {configurable: true, value: undefined});
    });
    await page.clock.install();
    await editor(page);
    const edit = await addText(page);
    const draft = '兼容存储中的定时草稿';
    await edit(draft);
    await page.clock.fastForward(5 * 60 * 1000);
    await edit('尚未进入兼容存储');

    await projectMenuAction(page, '本地自动存储恢复');
    await expect(snapshotChoices(page)).toHaveCount(1);
    await snapshotChoices(page).first().click();
    await restore(page).click();
    await expect(recovery(page)).toHaveCount(0);
    await expect(textLayer(page)).toHaveText(draft);
});

test('服务端返回 HTTP 错误后保留草稿，点击状态重试可真实保存', async ({page}) => {
    await page.clock.install();
    const {id, headers} = await editor(page);
    const draft = '服务端返回错误时保留的草稿';
    await (await addText(page))(draft);
    const update = '**/api/project/update';
    await page.route(update, route => route.fulfill({
        status: 503, json: {code: 503, msg: '测试服务暂不可用'},
    }), {times: 1});
    const rejected = page.waitForResponse(update);
    await projectMenuAction(page, '保存项目');
    expect((await rejected).status()).toBe(503);
    await expect(saveFailure(page)).toBeVisible();
    await expect(textLayer(page)).toHaveText(draft);
    expect(await serverText(page, id, headers)).toEqual([]);

    const retry = page.waitForResponse(update);
    await saveFailure(page).click();
    expect(await (await retry).json()).toMatchObject({code: 200, data: true});
    await expect(page.getByRole('button', {name: /^已保存 /})).toBeVisible();
    expect(await serverText(page, id, headers)).toEqual([draft]);

    await page.reload();
    await expect(textLayer(page)).toHaveText(draft);
    await page.clock.fastForward(2_100);
    await expect(recovery(page)).toHaveCount(0);
    await projectMenuAction(page, '本地自动存储恢复');
    await expect(recovery(page).getByText('暂无本地快照', {exact: true})).toBeVisible();
    await expect.poll(() => page.evaluate(key => localStorage.getItem(key), `PROJECT_ERROR_${id}`)).toBeNull();
});
