/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFile, realpath} from 'node:fs/promises';
import {isAbsolute, join} from 'node:path';
import {expect, test, type Page} from '@playwright/test';
import {editor, localMysqlEnabled, login, publishProject, releaseUrl, renderedLayer, setup, uploadImage} from './editor-dock/support';
import {projectJson, responseData, startPlainExport, storeCanvas, submitImport, transferCanvas, transferTarget, transferText} from './fixtures/project-transfer';

type Project = Awaited<ReturnType<typeof editor>>;
type Asset = {name: string; url: string};
type Child = {id: string; name: string};

const designer = '#designer-ds-content';
const release = '.datavisool-project-release';

setup();

function rollbackTarget() {
    const target = transferTarget();
    const database = process.env.DATAVISOOL_TEST_TRANSFER_MYSQL_DATABASE ?? '';
    const port = process.env.DATAVISOOL_TEST_MYSQL_PORT ?? '';
    const user = process.env.DATAVISOOL_TEST_TRANSFER_MYSQL_USER ?? '';
    const password = process.env.DATAVISOOL_TEST_TRANSFER_MYSQL_PASSWORD ?? '';
    const root = process.env.DATAVISOOL_TEST_TRANSFER_RESOURCE_ROOT ?? '';
    test.skip(!localMysqlEnabled || !/^datavisool_dock_test_transfer_rollback_[a-z0-9_]+$/.test(database)
        || !user || !password || !isAbsolute(root), '需要独立的本机 MySQL 回滚测试库、专用账号和资源目录');
    const binary = process.env.DATAVISOOL_TEST_MYSQL_BINARY || 'mysql';
    const query = (sql: string) => execFileSync(binary, ['--no-defaults', '--protocol=TCP', '--host=127.0.0.1',
        '--port', port, '--user', user, '--database', database, '--batch', '--raw', '--skip-column-names'], {
        encoding: 'utf8', input: sql, env: {...process.env, MYSQL_PWD: password}, timeout: 10_000,
    }).trim();
    return {...target, root, query};
}

async function createChild(page: Page, project: Project, name: string, text: string) {
    const id = await responseData<string>(await page.request.post('/api/project/createSubProject', {
        headers: project.headers,
        data: {pid: project.id, name, dataJson: JSON.stringify(transferCanvas([transferText('child-text', text)]))},
    }));
    expect(id).toMatch(/^\d+$/);
    return id;
}

async function uploadScript(page: Page, project: Project, name: string, script: string) {
    expect(await responseData<boolean>(await page.request.post('/api/dynamicScript/saveOrUpdate', {
        headers: project.headers,
        multipart: {projectId: project.id, type: 'LOCAL', scriptFile: {name, mimeType: 'text/javascript', buffer: Buffer.from(script)}},
    }))).toBe(true);
}

function imageLayer(id: string, localUrl: string) {
    return {id, type: 'BaseImage', name: '项目图片', style: {type: 'local', localUrl, opacity: 1}};
}

async function imageLoaded(page: Page, surface: string, id: string) {
    const image = renderedLayer(page, surface, id).locator('img');
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    return new URL(await image.evaluate((element: HTMLImageElement) => element.currentSrc));
}

test('项目包导入写入中途失败时回滚资源和子项目，保留旧发布并可重试', async ({browser, page}, testInfo) => {
    const target = rollbackTarget();
    const targetRoot = await realpath(target.root);
    expect(targetRoot).not.toBe(await realpath(process.env.DATAVISOOL_TEST_RESOURCE_ROOT!));
    const suffix = randomUUID().replaceAll('-', '');
    const incomingImageName = `incoming-${suffix}.png`;
    const incomingScriptName = `incoming-${suffix}.js`;
    const incomingScript = `globalThis.__archiveIncoming = '${suffix}';`;
    const incomingChildName = `incoming-${suffix}`;
    const incomingChildText = '待导入子项目文字';
    const originalTextLayer = `original-text-${suffix}`;
    const originalText = '导入前已经发布的原稿';
    const originalScriptName = `original-${suffix}.js`;
    const originalScript = `globalThis.__archiveOriginal = '${suffix}';`;
    const originalImageBytes = await readFile(new URL('./fixtures/terrarium-120m.png', import.meta.url));

    const source = await editor(page);
    const sourceImage = await uploadImage(page, source.headers, incomingImageName);
    const sourceFile = await page.request.get(sourceImage);
    expect(sourceFile.ok()).toBe(true);
    const sourceImageBytes = await sourceFile.body();
    const sourceChild = await createChild(page, source, incomingChildName, incomingChildText);
    await uploadScript(page, source, incomingScriptName, incomingScript);
    await storeCanvas(page, source, [
        imageLayer('incoming-image', sourceImage),
        {id: 'incoming-reference', type: 'ScreenReference', name: '待导入子项目', style: {screenId: sourceChild}},
    ]);
    const sourceJson = await projectJson(page, source.id, source.headers);
    const download = await startPlainExport(page);
    const zip = testInfo.outputPath('archive-import-rollback.zip');
    await download.saveAs(zip);
    expect(await download.failure()).toBeNull();

    const targetPage = await browser.newPage({baseURL: target.url});
    const visitor = await browser.newPage({baseURL: target.url});
    try {
        const project = await editor(targetPage, await login(targetPage, target.account));
        const originalImage = await responseData<string>(await targetPage.request.post('/api/image/upload', {
            headers: project.headers,
            multipart: {file: {name: `original-${suffix}.png`, mimeType: 'image/png', buffer: originalImageBytes}},
        }));
        const originalChild = await createChild(targetPage, project, `original-${suffix}`, '原有子项目文字');
        await uploadScript(targetPage, project, originalScriptName, originalScript);
        await storeCanvas(targetPage, project, [transferText(originalTextLayer, originalText), imageLayer('original-image', originalImage)]);

        const projectData = (id = project.id) => projectJson(targetPage, id, project.headers);
        const children = async () => responseData<Child[]>(await targetPage.request.get(`/api/project/getSubProjectList/${project.id}`, {
            headers: project.headers,
        }));
        const images = async () => responseData<Asset[]>(await targetPage.request.get('/api/image/getUserUploadedImageList', {
            headers: project.headers,
        }));
        const scripts = async () => responseData<Asset[]>(await targetPage.request.get('/api/dynamicScript/list', {
            headers: project.headers, params: {projectId: project.id},
        }));
        const [before, childBefore, childrenBefore, scriptsBefore] = await Promise.all([
            projectData(), projectData(originalChild), children(), scripts(),
        ]);
        expect(childrenBefore).toEqual([expect.objectContaining({id: originalChild})]);
        const originalScriptUrl = scriptsBefore.find(script => script.name === originalScriptName)?.url;
        expect(originalScriptUrl).toMatch(/^\/static\/lib\/[\w-]+\.js$/);
        expect(originalImage).toMatch(/^\/static\/images\/[\w-]+\.png$/);
        const oldRelease = await publishProject(targetPage);
        const checkOldRelease = async () => {
            await visitor.goto(releaseUrl(oldRelease));
            await expect(renderedLayer(visitor, release, originalTextLayer)).toHaveText(originalText);
            expect((await imageLoaded(visitor, release, 'original-image')).pathname).toBe(originalImage);
            await expect.poll(() => visitor.evaluate(() => Reflect.get(window, '__archiveOriginal'))).toBe(suffix);
            expect(await readFile(join(targetRoot, originalImage))).toEqual(originalImageBytes);
            expect(await readFile(join(targetRoot, originalScriptUrl!), 'utf8')).toBe(originalScript);
        };
        await checkOldRelease();

        const {query} = target;
        // Confirm the configured database and resource root belong to the target page before installing the fault.
        expect(query(`SELECT id FROM project WHERE id = ${project.id} AND LOCATE('${originalTextLayer}', data_json) > 0;`)).toBe(project.id);

        const audit = `dv_archive_audit_${suffix}`;
        const fault = `dv_archive_fault_${suffix}`;
        const imageRow = `FROM image WHERE name = '${incomingImageName}'`;
        const scriptRow = `FROM dynamic_script WHERE name = '${incomingScriptName}' AND project_id = ${project.id}`;
        const childRow = `FROM project WHERE name = '${incomingChildName}' AND pid = ${project.id}`;
        const importCounts = () => query(`SELECT (SELECT COUNT(*) ${imageRow}), (SELECT COUNT(*) ${scriptRow}), (SELECT COUNT(*) ${childRow});`);
        expect(importCounts()).toBe('0\t0\t0');
        try {
            // The MEMORY table retains proof of the writes visible inside the transaction before it is rolled back.
            query(`CREATE TABLE ${audit} (image_url VARCHAR(255), script_url VARCHAR(255), child_id BIGINT) ENGINE=MEMORY;
DELIMITER //
CREATE TRIGGER ${fault} BEFORE UPDATE ON project FOR EACH ROW
BEGIN
    IF OLD.id = ${project.id} AND NOT (NEW.data_json <=> OLD.data_json) THEN
        INSERT INTO ${audit} VALUES ((SELECT url ${imageRow}), (SELECT url ${scriptRow}), (SELECT id ${childRow}));
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'archive rollback test';
    END IF;
END//
DELIMITER ;`);

            const failed = await submitImport(targetPage, zip, '');
            const error = '系统错误, 请联系管理员';
            expect(await failed.json()).toMatchObject({code: 10005, msg: error});
            await expect(targetPage.getByText(error, {exact: true})).toBeVisible();
            const [imageFile, scriptFile, childId, extra] = query(`SELECT * FROM ${audit};`).split('\t');
            expect(extra).toBeUndefined();
            expect(imageFile).toMatch(/^[\w-]+\.png$/);
            expect(scriptFile).toMatch(/^[\w-]+\.js$/);
            expect(childId).toMatch(/^\d+$/);
            expect(importCounts()).toBe('0\t0\t0');
            await expect(readFile(join(targetRoot, 'static', 'images', imageFile))).rejects.toMatchObject({code: 'ENOENT'});
            await expect(readFile(join(targetRoot, 'static', 'lib', scriptFile))).rejects.toMatchObject({code: 'ENOENT'});
        } finally {
            query(`DROP TRIGGER IF EXISTS ${fault}; DROP TABLE IF EXISTS ${audit};`);
        }
        expect(await projectData()).toBe(before);
        expect(await projectData(originalChild)).toBe(childBefore);
        expect(await children()).toEqual(childrenBefore);
        expect(await scripts()).toEqual(scriptsBefore);
        await expect(renderedLayer(targetPage, designer, originalTextLayer)).toHaveText(originalText);
        await checkOldRelease();

        expect((await submitImport(targetPage, zip, '')).ok()).toBe(true);
        await expect(renderedLayer(targetPage, designer, 'incoming-reference')).toHaveText(incomingChildText, {timeout: 15_000});
        expect(importCounts()).toBe('1\t1\t1');
        expect(await children()).toEqual(expect.arrayContaining([
            ...childrenBefore, expect.objectContaining({name: incomingChildName}),
        ]));
        const imageUrl = await imageLoaded(targetPage, designer, 'incoming-image');
        expect(imageUrl.origin).toBe(target.url);
        expect(await images()).toContainEqual(expect.objectContaining({name: incomingImageName, url: imageUrl.pathname}));
        const importedImage = await targetPage.request.get(imageUrl.href);
        expect(importedImage.ok()).toBe(true);
        expect(await importedImage.body()).toEqual(sourceImageBytes);
        const importedScript = (await scripts()).find(script => script.name === incomingScriptName);
        expect(importedScript).toBeDefined();
        const scriptResponse = await targetPage.request.get(importedScript!.url);
        expect(scriptResponse.ok()).toBe(true);
        expect(await scriptResponse.text()).toBe(incomingScript);

        const newRelease = await publishProject(targetPage, {increment: true});
        expect(newRelease).not.toBe(oldRelease);
        await visitor.goto(releaseUrl(newRelease));
        await expect(renderedLayer(visitor, release, 'incoming-reference')).toHaveText(incomingChildText);
        expect((await imageLoaded(visitor, release, 'incoming-image')).pathname).toBe(imageUrl.pathname);
        await expect.poll(() => visitor.evaluate(() => Reflect.get(window, '__archiveIncoming'))).toBe(suffix);
        await checkOldRelease();
        expect(await projectJson(page, source.id, source.headers)).toBe(sourceJson);
    } finally {
        await Promise.all([targetPage.close(), visitor.close()]);
    }
});
