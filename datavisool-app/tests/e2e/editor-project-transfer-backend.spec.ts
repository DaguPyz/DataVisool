/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {strFromU8, unzipSync} from 'fflate';
import {backWithinDocument, editor, layers, login, open, publishProject, releaseUrl, renderedLayer, save, setup, uploadImage} from './editor-dock/support';
import {listenHttp, serveLoopbackApp} from './fixtures/local-transports';
import {
    importEndpoint, openProjectFileChooser, projectAction, projectJson, responseData, selectImportFile,
    startPlainExport, storeCanvas, submitImport, transferCanvas, transferTarget, transferText,
} from './fixtures/project-transfer';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';

setup();

const canvas = '#designer-ds-content';
const release = '.datavisool-project-release';

async function navigate(page: Page, id: string) {
    await backWithinDocument(page, `/designer?id=${id}`);
    await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.currentManager?.id)).toBe(id);
}

test('真实项目包往返恢复原画布，导入期间排队的保存不覆盖导入结果', async ({browser, baseURL}, testInfo) => {
    let deliverImport!: () => void;
    const holdImport = new Promise<void>(resolve => { deliverImport = resolve; });
    // Forward the original multipart request and hold only the real server response.
    const proxy = await serveLoopbackApp(baseURL ?? '', {
        beforeResponse: path => path === importEndpoint ? holdImport : undefined,
    });

    let page: Page | undefined;
    try {
        page = await browser.newPage({baseURL: proxy.origin});
        const {id, headers} = await editor(page);
        await page.getByRole('toolbar', {name: '画布工具'}).getByRole('button', {name: '添加基础文本'}).click();
        await expect.poll(async () => (await layers(page!)).length).toBe(1);
        const [sourceLayer] = await layers(page);
        const archive = await startPlainExport(page);
        const archivePath = testInfo.outputPath('round-trip.zip');
        await archive.saveAs(archivePath);
        expect(await archive.failure()).toBeNull();

        const target = await editor(page, headers);
        expect(target.id).not.toBe(id);
        expect(await layers(page)).toHaveLength(0);
        const saveRequests: string[] = [];
        page.on('request', request => {
            if (new URL(request.url()).pathname === '/api/project/update') saveRequests.push(request.url());
        });

        const dialog = await selectImportFile(page, archivePath);
        await dialog.getByRole('button', {name: '开始导入'}).click();
        await expect.poll(() => projectJson(page!, target.id, headers)).toContain(sourceLayer.id);
        await expect(dialog).toHaveCount(0);
        await projectAction(page, '保存项目');
        await expect(page.getByRole('button', {name: '保存中'})).toBeVisible();
        const response = page.waitForResponse(response => new URL(response.url()).pathname === importEndpoint);
        deliverImport();
        expect((await response).ok()).toBe(true);
        await expect(renderedLayer(page, canvas, sourceLayer.id).locator('.base-text-component')).toBeVisible();
        await expect.poll(async () => (await layers(page!)).map(layer => layer.type)).toEqual(['BaseText']);
        await expect(page).toHaveURL(url => url.pathname === '/designer' && url.searchParams.get('id') === target.id);
        expect(saveRequests).toEqual([]);
    } finally {
        deliverImport();
        await page?.close();
        await proxy.close();
    }
});

test('子项目导出使用当前画布的 ID、名称和数据', async ({page}) => {
    const {id, headers} = await editor(page);
    const toolbar = page.getByRole('toolbar', {name: '画布工具'});
    await toolbar.getByRole('button', {name: '添加基础文本'}).click();
    const created = await page.request.post('/api/project/createSubProject', {
        headers, data: {pid: id, name: '导出子项目', dataJson: '{"canvasManager":{"width":710,"height":480}}'},
    });
    const body = await created.json();
    expect(body.code).toBe(200);
    const child = String(body.data);
    await open(page, '子项目');
    await page.locator('.sub-project-item').filter({hasText: '导出子项目'}).click();
    await expect.poll(() => page.evaluate(() => window.DATAVISOOL_ENV.currentManager?.id)).toBe(child);
    await toolbar.getByRole('button', {name: '添加基础色块'}).click();
    await expect.poll(async () => (await layers(page)).length).toBe(1);
    const request = page.waitForRequest('**/api/export/exportProject', {timeout: 15_000});
    const archive = await startPlainExport(page);
    expect(archive.suggestedFilename()).toBe('导出子项目.zip');
    const payload = (await request).postDataJSON();
    const entry = payload.projects.find((project: {isEntry: boolean}) => project.isEntry);
    expect(entry).toMatchObject({sourceProjectId: child, sourcePid: id, name: '导出子项目'});
    expect(payload.projects).toContainEqual(expect.objectContaining({sourceProjectId: id, isEntry: false}));
    expect(payload).toMatchObject({id: child, name: '导出子项目'});
    expect(JSON.parse(ProjectDataCodecUtil.decompressIfNeeded(entry.projectJson))).toMatchObject({canvasManager: {width: 710}});
    expect(await archive.failure()).toBeNull();
});

test('切换项目后忽略旧文件选择', async ({page}) => {
    const {headers} = await editor(page);
    const target = await page.request.post('/api/project/create', {
        headers, data: {name: '切换后的项目', dataJson: '{}'},
    });
    const nextId = String((await target.json()).data);
    let uploads = 0;
    await page.route('**/api/import/importProject', route => {
        uploads++;
        return route.abort();
    });

    const chooser = await openProjectFileChooser(page);
    await navigate(page, nextId);
    await chooser.setFiles({name: 'unused.zip', mimeType: 'application/zip', buffer: Buffer.from('unused')});
    await expect(page.getByRole('dialog', {name: '导入项目'})).toHaveCount(0);
    expect(uploads).toBe(0);
});

test('切换项目会关闭已经打开的导出确认窗口', async ({page}) => {
    const {headers} = await editor(page);
    const target = await page.request.post('/api/project/create', {
        headers, data: {name: '新导出上下文', dataJson: '{}'},
    });
    const nextId = String((await target.json()).data);
    await projectAction(page, '导出项目');
    const dialog = page.getByRole('dialog', {name: '导出选项'});
    await expect(dialog).toBeVisible();
    await navigate(page, nextId);
    await expect(dialog).toHaveCount(0);
});

test('加密项目包跨实例迁移，校验口令并恢复图片和子项目引用后继续编辑发布', async ({browser, page}, testInfo) => {
    const {url: targetUrl, account} = transferTarget();
    const fixtureId = randomUUID();
    const source = await editor(page);
    const sourceImageUrl = await uploadImage(page, source.headers, `转移图片-${fixtureId}.png`);
    const childName = `转移子项目-${fixtureId}`;
    const childText = '加密包中的子项目文本';
    const sourceChild = await responseData<string>(await page.request.post('/api/project/createSubProject', {
        headers: source.headers, data: {
            pid: source.id, name: childName, dataJson: JSON.stringify(transferCanvas([transferText('transfer-child-text', childText)])),
        },
    }));
    expect(sourceChild).toMatch(/^\d+$/);
    const imageId = 'transfer-image';
    const referenceId = 'transfer-reference';
    await storeCanvas(page, source, [
        {id: imageId, type: 'BaseImage', name: '随包迁移的图片', style: {type: 'local', localUrl: sourceImageUrl, opacity: 1}},
        {id: referenceId, type: 'ScreenReference', name: '随包迁移的子项目引用', style: {screenId: sourceChild}},
    ]);
    const sourceJson = await projectJson(page, source.id, source.headers);
    const sourceFile = await page.request.get(sourceImageUrl);
    expect(sourceFile.ok()).toBe(true);
    await expect(renderedLayer(page, canvas, referenceId).getByText(childText, {exact: true})).toBeVisible();

    const passphrase = `Archive-${fixtureId}`;
    await projectAction(page, '导出项目');
    const exportDialog = page.getByRole('dialog', {name: '导出选项'});
    await expect(exportDialog.getByRole('checkbox', {name: '整包加密'})).toBeChecked();
    await exportDialog.getByPlaceholder('请输入导出口令').fill(passphrase);
    const confirmPassphrase = exportDialog.getByPlaceholder('请再次输入导出口令');
    await confirmPassphrase.fill('输入不一致');
    const next = exportDialog.getByRole('button', {name: '下一步'});
    await next.click();
    await expect(exportDialog.getByText('两次输入的导出口令不一致')).toBeVisible();
    await confirmPassphrase.fill(passphrase);
    const [archive] = await Promise.all([page.waitForEvent('download', {timeout: 15_000}), next.click()]);
    const archivePath = testInfo.outputPath('encrypted-transfer.zip');
    await archive.saveAs(archivePath);
    expect(await archive.failure()).toBeNull();

    const targetPage = await browser.newPage({baseURL: targetUrl});
    try {
        const target = await editor(targetPage, await login(targetPage, account));
        const originalText = '导入失败时必须保留的目标原稿';
        await storeCanvas(targetPage, target, [transferText('transfer-original', originalText)]);
        const before = await projectJson(targetPage, target.id, target.headers);
        const children = async () => responseData<Array<{id: string; name: string}>>(await targetPage.request.get(
            `/api/project/getSubProjectList/${target.id}`, {headers: target.headers},
        ));
        const images = async () => responseData<Array<{url: string}>>(await targetPage.request.get(
            '/api/image/getUserUploadedImageList', {headers: target.headers},
        ));
        const beforeImages = (await images()).map(image => image.url).sort();
        await expect(targetPage.locator(canvas).getByText(originalText, {exact: true})).toBeVisible();

        for (const [attempt, error] of [['', '缺少导入口令（该项目包已加密）'], ['错误口令', '导入口令错误']]) {
            const failed = await submitImport(targetPage, archivePath, attempt);
            expect(await failed.json()).toMatchObject({code: 10001, msg: error});
            await expect(targetPage.getByText(error, {exact: true})).toBeVisible();
            expect(await projectJson(targetPage, target.id, target.headers)).toBe(before);
            expect(await children()).toEqual([]);
            expect((await images()).map(image => image.url).sort()).toEqual(beforeImages);
            await expect(targetPage.locator(canvas).getByText(originalText, {exact: true})).toBeVisible();
        }

        expect((await submitImport(targetPage, archivePath, passphrase)).ok()).toBe(true);
        const restoredReference = renderedLayer(targetPage, canvas, referenceId);
        await expect(restoredReference.getByText(childText, {exact: true})).toBeVisible({timeout: 15_000});
        await expect(targetPage.locator(canvas).getByText(originalText, {exact: true})).toHaveCount(0);
        const restoredChildren = await children();
        expect(restoredChildren).toEqual([expect.objectContaining({name: childName, id: expect.stringMatching(/^\d+$/)})]);
        const [{id: targetChild}] = restoredChildren;
        expect(targetChild).not.toBe(sourceChild);
        const state = JSON.parse(await projectJson(targetPage, target.id, target.headers));
        expect(state.layerManager.elemConfigs[referenceId].style.screenId).toBe(targetChild);

        const image = renderedLayer(targetPage, canvas, imageId).getByRole('img', {name: '图片组件'});
        await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
        const imageUrl = new URL(await image.evaluate((element: HTMLImageElement) => element.currentSrc));
        expect(imageUrl.origin).toBe(targetUrl);
        expect(beforeImages).not.toContain(imageUrl.pathname);
        expect(await images()).toContainEqual(expect.objectContaining({url: imageUrl.pathname}));
        const copied = await targetPage.request.get(imageUrl.href);
        expect(copied.ok()).toBe(true);
        expect(await copied.body()).toEqual(await sourceFile.body());

        await targetPage.getByRole('toolbar', {name: '画布工具'}).getByRole('button', {name: '添加基础色块'}).click();
        const colorBlock = (await layers(targetPage)).find(layer => layer.type === 'BaseColorBlock');
        expect(colorBlock).toBeDefined();
        await save(targetPage);
        await targetPage.reload();
        await expect(renderedLayer(targetPage, canvas, colorBlock!.id)).toBeVisible();
        const releaseId = await publishProject(targetPage);
        const visitor = await browser.newPage({baseURL: targetUrl});
        try {
            await visitor.goto(releaseUrl(releaseId));
            await expect(renderedLayer(visitor, release, colorBlock!.id)).toBeVisible();
            await expect(renderedLayer(visitor, release, referenceId).getByText(childText, {exact: true})).toBeVisible();
            const publishedImage = renderedLayer(visitor, release, imageId).locator('img');
            await expect.poll(() => publishedImage.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
        } finally {
            await visitor.close();
        }
        expect(await projectJson(page, source.id, source.headers)).toBe(sourceJson);
    } finally {
        await targetPage.close();
    }
});

type TransferDatabase = {database: string; username: string; password: string; port: string};
type SourceEntry = {id: string; name: string};

async function addTransferDatabase(page: Page, name: string, fixture: TransferDatabase) {
    await page.goto('/home/database');
    await page.getByRole('button', {name: '新建数据源', exact: true}).first().click();
    const form = page.locator('.datasource-panel');
    await form.getByRole('combobox').click();
    await page.getByRole('option', {name: 'MySQL', exact: true}).click();
    await form.getByPlaceholder('请输入数据库显示名称').fill(name);
    await form.getByPlaceholder('请输入 IP / 域名').fill('127.0.0.1');
    await form.getByPlaceholder('请输入端口').fill(fixture.port);
    await form.getByPlaceholder('请输入用户名').fill(fixture.username);
    await form.getByPlaceholder('请输入密码').fill(fixture.password);
    await form.getByPlaceholder('请输入数据库名称').fill(fixture.database);
    const [saved] = await Promise.all([
        page.waitForResponse(response => new URL(response.url()).pathname === '/api/commonDatabase/add', {timeout: 15_000}),
        form.getByRole('button', {name: '创建连接', exact: true}).click(),
    ]);
    const id = String(await responseData<string | number>(saved));
    expect(id).toMatch(/^\d+$/);
    return id;
}

test('加密包跨实例迁移公共 API 与数据库，重新导入复用连接并在匿名发布中查询', async ({page, browser, baseURL}, testInfo) => {
    const target = transferTarget();
    const fixture: TransferDatabase = {
        database: process.env.DATAVISOOL_TEST_TRANSFER_DATA_DATABASE ?? '',
        username: process.env.DATAVISOOL_TEST_TRANSFER_DATA_USER ?? '',
        password: process.env.DATAVISOOL_TEST_TRANSFER_DATA_PASSWORD ?? '',
        port: process.env.DATAVISOOL_TEST_MYSQL_PORT ?? '',
    };
    test.skip(!/^datavisool_transfer_data_[a-z0-9_]+$/.test(fixture.database)
        || !/^[1-9]\d{0,4}$/.test(fixture.port) || Number(fixture.port) > 65535 || !fixture.username || !fixture.password,
    '需要本机独立读数库及只读连接账号');

    const fixtureId = randomUUID();
    const sourceOrigin = new URL(baseURL!).origin;
    const targetOrigin = new URL(target.url).origin;
    const apiKey = `transfer-fixture-${fixtureId}`;
    const name = `项目迁移-${fixtureId}`;
    const dbName = `项目包只读数据源-${fixture.database}`;
    const origins = new Set([sourceOrigin, targetOrigin]);
    const apiReads: Array<{origin: string; reading: string}> = [];
    let apiReading = '源实例 API 实时读数';
    const service = await listenHttp((request, response) => {
        const origin = request.headers.origin ?? '';
        const url = new URL(request.url ?? '/', 'http://127.0.0.1');
        if (!origins.has(origin) || url.pathname !== '/reading') {
            response.writeHead(404).end();
            return;
        }
        response.setHeader('Access-Control-Allow-Origin', origin);
        response.setHeader('Access-Control-Allow-Headers', 'X-API-Key');
        response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        response.setHeader('Vary', 'Origin');
        response.setHeader('Cache-Control', 'no-store');
        if (request.method === 'OPTIONS') {
            response.writeHead(204).end();
            return;
        }
        if (request.method !== 'GET' || request.headers['x-api-key'] !== apiKey || url.searchParams.get('sample') !== fixtureId) {
            response.writeHead(401).end();
            return;
        }
        apiReads.push({origin, reading: apiReading});
        response.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({reading: apiReading}));
    });

    const [apiLayer, duplicateApiLayer] = ['transfer-public-api', 'transfer-duplicate-api'];
    const [dbLayer, duplicateDbLayer] = ['transfer-database', 'transfer-duplicate-database'];
    const dbReading = '跨实例数据库实时读数';
    const sql = 'SELECT reading FROM transfer_readings WHERE id = 1';
    const expectReadings = async (view: Page, surface: string) => {
        await expect(renderedLayer(view, surface, apiLayer).getByText(apiReading, {exact: true})).toBeVisible();
        await expect(renderedLayer(view, surface, duplicateApiLayer).getByText(apiReading, {exact: true})).toBeVisible();
        await expect(renderedLayer(view, surface, dbLayer).getByText(dbReading, {exact: true})).toBeVisible();
        await expect(renderedLayer(view, surface, duplicateDbLayer).getByText(dbReading, {exact: true})).toBeVisible();
    };
    const expectPreviewReadings = async (designer: Page, dbId: string) => {
        const [preview, query] = await Promise.all([
            designer.waitForEvent('popup', {timeout: 15_000}),
            designer.context().waitForEvent('response', {
                predicate: response => new URL(response.url()).pathname === '/api/db/executor/execute'
                    && response.request().postDataJSON()?.id === dbId,
                timeout: 15_000,
            }),
            open(designer, '预览项目'),
        ]);
        try {
            expect(await responseData<Array<{reading: string}>>(query)).toEqual([{reading: dbReading}]);
            expect(query.request().postDataJSON()).toMatchObject({id: dbId, statement: Buffer.from(sql).toString('base64')});
            await expectReadings(preview, '.datavisool-project-view');
        } finally {
            await preview.close();
        }
    };
    const listApis = async (ownerPage: Page, headers: Record<string, string>) => {
        const entries = await responseData<SourceEntry[]>(await ownerPage.request.get('/api/commonApi/quickSearch', {
            headers, params: {search: name},
        }));
        return entries.map(({id, name}) => ({id, name}));
    };
    const listDatabases = async (ownerPage: Page, headers: Record<string, string>) => (
        await responseData<SourceEntry[]>(await ownerPage.request.get('/api/commonDatabase/list', {headers}))
    ).filter(entry => entry.name === dbName);

    try {
        const headers = await login(page);
        const sourceDb = await addTransferDatabase(page, dbName, fixture);
        const duplicateDb = await addTransferDatabase(page, dbName, fixture);
        expect(duplicateDb).not.toBe(sourceDb);
        const apiConfig = {
            name, url: `${service.origin}/reading`, method: 'GET',
            params: JSON.stringify({sample: fixtureId}), headers: JSON.stringify({'X-API-Key': apiKey}),
        };
        const createApi = async () => responseData<number>(await page.request.post('/api/commonApi/create', {
            headers, data: apiConfig,
        }));
        expect(await createApi()).toBe(1);
        expect(await createApi()).toBe(1);
        const sourceApis = await listApis(page, headers);
        expect(sourceApis).toHaveLength(2);
        const [{id: sourceApi}, {id: duplicateApi}] = sourceApis;
        expect(duplicateApi).not.toBe(sourceApi);
        const source = await editor(page, headers);
        await storeCanvas(page, source, [
            {id: apiLayer, type: 'BaseText', name: '公共 API 读数', data: {
                sourceType: 'commonApi', commonApi: {commonApiId: sourceApi, filter: 'value => value.reading'},
            }},
            {id: dbLayer, type: 'BaseText', name: '数据库读数', data: {
                sourceType: 'database', database: {targetDb: sourceDb, sql, filter: 'rows => rows[0].reading'},
            }},
            {id: duplicateApiLayer, type: 'BaseText', name: '重复配置的公共 API 读数', data: {
                sourceType: 'commonApi', commonApi: {commonApiId: duplicateApi, filter: 'value => value.reading'},
            }},
            {id: duplicateDbLayer, type: 'BaseText', name: '重复配置的数据库读数', data: {
                sourceType: 'database', database: {targetDb: duplicateDb, sql, filter: 'rows => rows[0].reading'},
            }},
        ]);
        await expectPreviewReadings(page, sourceDb);

        const passphrase = `Data-${fixtureId}`;
        const exportModes: string[] = [];
        page.on('request', request => {
            if (new URL(request.url()).pathname === '/api/export/exportProject')
                exportModes.push(request.postDataJSON().secretMode);
        });
        const openRiskWarning = async () => {
            await projectAction(page, '导出项目');
            const options = page.getByRole('dialog', {name: '导出选项'});
            const encrypt = options.getByRole('checkbox', {name: '整包加密'});
            await expect(encrypt).toBeChecked();
            await expect(encrypt).toBeDisabled();
            await options.getByPlaceholder('请输入导出口令').fill(passphrase);
            await options.getByPlaceholder('请再次输入导出口令').fill(passphrase);
            await options.getByRole('button', {name: '下一步'}).click();
            const warning = page.getByRole('dialog', {name: '导出风险提示'});
            await expect(warning.getByText(`公共 API「${name}」包含敏感请求头：X-API-Key`).first()).toBeVisible();
            await expect(warning.getByText(`数据库「${dbName}」包含连接密码`).first()).toBeVisible();
            return warning;
        };
        const canceled = await openRiskWarning();
        await canceled.getByRole('button', {name: '取消', exact: true}).click();
        await expect(canceled).toHaveCount(0);
        expect(exportModes).toEqual([]);
        const warning = await openRiskWarning();
        const [archive] = await Promise.all([
            page.waitForEvent('download', {timeout: 15_000}),
            warning.getByRole('button', {name: '继续导出'}).click(),
        ]);
        expect(exportModes).toEqual(['passphrase-v1']);
        const archivePath = testInfo.outputPath('encrypted-datasources.zip');
        await archive.saveAs(archivePath);
        expect(await archive.failure()).toBeNull();
        const files = unzipSync(await readFile(archivePath));
        expect(Object.keys(files).sort()).toEqual(['manifest.json', 'payload.enc']);
        const manifest = strFromU8(files['manifest.json']);
        expect(JSON.parse(manifest)).toMatchObject({encryption: {algorithm: 'passphrase-v1'}});
        const payload = strFromU8(files['payload.enc']);
        expect([apiKey, fixture.password].some(secret => manifest.includes(secret) || payload.includes(secret))).toBe(false);

        apiReading = '目标预览 API 实时读数';
        const targetPage = await browser.newPage({baseURL: target.url});
        try {
            const targetHeaders = await login(targetPage, target.account);
            expect(await listApis(targetPage, targetHeaders)).toEqual([]);
            const previousDatabases = await listDatabases(targetPage, targetHeaders);
            expect(previousDatabases.length).toBeLessThanOrEqual(1);
            const importIntoNewProject = async () => {
                const project = await editor(targetPage, targetHeaders);
                expect((await submitImport(targetPage, archivePath, passphrase)).ok()).toBe(true);
                await expect(renderedLayer(targetPage, canvas, apiLayer)).toBeVisible();
                await expect(renderedLayer(targetPage, canvas, dbLayer)).toBeVisible();
                const state = JSON.parse(await projectJson(targetPage, project.id, targetHeaders));
                const {elemConfigs} = state.layerManager;
                const apiId = elemConfigs[apiLayer].data.commonApi.commonApiId as string;
                const dbId = elemConfigs[dbLayer].data.database.targetDb as string;
                expect(elemConfigs[duplicateApiLayer].data.commonApi.commonApiId).toBe(apiId);
                expect(elemConfigs[duplicateDbLayer].data.database.targetDb).toBe(dbId);
                await expectPreviewReadings(targetPage, dbId);
                return {apiId, dbId};
            };
            const imported = await importIntoNewProject();
            if (previousDatabases.length) expect(imported.dbId).toBe(previousDatabases[0].id);
            expect(await importIntoNewProject()).toEqual(imported);
            expect(await listApis(targetPage, targetHeaders)).toEqual([{id: imported.apiId, name}]);
            expect(await listDatabases(targetPage, targetHeaders)).toEqual([expect.objectContaining({
                id: imported.dbId, name: dbName, allowSqlScript: false,
            })]);

            const releaseId = await publishProject(targetPage);
            apiReading = '匿名发布 API 实时读数';
            const visitor = await browser.newPage({baseURL: target.url});
            try {
                const [query] = await Promise.all([
                    visitor.waitForResponse(response => new URL(response.url()).pathname === '/api/release/executeDatabase',
                        {timeout: 15_000}),
                    visitor.goto(releaseUrl(releaseId)),
                ]);
                expect(await responseData<Array<{reading: string}>>(query)).toEqual([{reading: dbReading}]);
                expect(query.request().postDataJSON()).toMatchObject({releaseId, runtimeDataSourceId: expect.any(String)});
                await expectReadings(visitor, release);
            } finally {
                await visitor.close();
            }
            expect(apiReads).toEqual(expect.arrayContaining([
                {origin: sourceOrigin, reading: '源实例 API 实时读数'},
                {origin: targetOrigin, reading: '目标预览 API 实时读数'},
                {origin: targetOrigin, reading: '匿名发布 API 实时读数'},
            ]));
        } finally {
            await targetPage.close();
        }
    } finally {
        await service.close();
    }
});
