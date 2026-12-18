/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {randomUUID} from 'node:crypto';
import {readdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {expect, test, type Locator, type Page} from '@playwright/test';
import {isolatedMysqlQuery, localMysqlEnabled, login, open, renderedLayer, setup} from './editor-dock/support';
import {projectAction, responseData, transferCanvas, transferText} from './fixtures/project-transfer';

setup();

const coverEndpoint = '/api/project/cover';
const designer = '#designer-ds-content';
const titleLayer = 'cover-test-title';
type Project = {id: string; name: string; cover?: string | null};
type Headers = Awaited<ReturnType<typeof login>>;
type CoverFile = {name: string; mimeType: string; buffer: Buffer};

async function seedProject(page: Page, headers: Headers, prefix: string, pid?: string): Promise<Project> {
    const name = `${prefix}-${randomUUID().slice(0, 8)}`;
    const data = {name, pid, dataJson: JSON.stringify(transferCanvas([transferText(titleLayer, name)]))};
    const route = pid ? '/api/project/createSubProject' : '/api/project/create';
    const id = await responseData<string>(await page.request.post(route, {headers, data}));
    expect(id).toMatch(/^\d+$/);
    return {id, name};
}

async function png(page: Page, width: number, height: number): Promise<CoverFile> {
    const suffix = randomUUID().replaceAll('-', '');
    const encoded = await page.evaluate(({width, height, suffix}) => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const draw = canvas.getContext('2d')!;
        draw.fillStyle = `#${suffix.slice(0, 6)}`;
        draw.fillRect(0, 0, width, height);
        draw.fillStyle = `#${suffix.slice(6, 12)}`;
        draw.fillRect(0, 0, width / 2, height / 2);
        return canvas.toDataURL('image/png').split(',')[1];
    }, {width, height, suffix});
    return {name: `cover-${suffix}.png`, mimeType: 'image/png', buffer: Buffer.from(encoded, 'base64')};
}

function getProject(page: Page, headers: Headers, project: Project) {
    return page.request.get(`/api/project/getProjectInfo/${project.id}`, {headers}).then(responseData<Project | null>);
}

function uploadCover(page: Page, headers: Headers, project: Project, file: CoverFile) {
    return page.request.post(coverEndpoint, {headers, multipart: {id: project.id, file}});
}

async function openDesigner(page: Page, project: Project) {
    await page.goto(`/designer?id=${project.id}`);
    await expect(renderedLayer(page, designer, titleLayer)).toHaveText(project.name);
}

async function openCover(page: Page) {
    await projectAction(page, '设置封面快照');
    const dialog = page.locator('.cover-config-modal');
    await expect(dialog).toBeVisible();
    return dialog;
}

function waitForCover(page: Page) {
    return page.waitForResponse(response => new URL(response.url()).pathname === coverEndpoint);
}

async function submitCover(page: Page, dialog: Locator) {
    const saved = waitForCover(page);
    await dialog.getByRole('button', {name: '保存封面', exact: true}).click();
    const url = await responseData<string>(await saved);
    expect(url).toMatch(/^\/static\/covers\/\d{4}\/\d{2}\/\d{2}\//);
    await expect(dialog).toHaveCount(0);
    return url;
}

async function openProjectList(page: Page, name: string) {
    await page.goto('/home/server');
    const search = page.getByPlaceholder('搜索项目并回车');
    await search.fill(name);
    await search.press('Enter');
    await expect(projectCard(page, name)).toBeVisible();
}

function projectCard(page: Page, name: string) {
    return page.getByRole('article', {name, exact: true});
}

function confirmation(page: Page, title: string) {
    return page.getByRole('dialog').filter({has: page.getByText(title, {exact: true})});
}

async function projectMenu(page: Page, project: Project, label: string) {
    await projectCard(page, project.name).getByRole('button', {name: '更多操作', exact: true}).click();
    await page.locator('.project-item-menu').getByRole('menuitem', {name: label, exact: true}).click();
}

async function expectDecodedImage(image: Locator, expected?: [number, number]) {
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
    if (expected) {
        expect(await image.evaluate((node: HTMLImageElement) => [node.naturalWidth, node.naturalHeight])).toEqual(expected);
    }
}

async function expectStoredCover(page: Page, id: string, url: string, cover: CoverFile) {
    const response = await page.request.get(url);
    expect(response.status(), `项目 ${id} 的封面资源 ${url}`).toBe(200);
    expect(response.headers()['content-type']).toContain(cover.mimeType);
    expect((await response.body()).equals(cover.buffer)).toBe(true);
}

test('从子项目设置主项目封面，取消与移除不上传，保存后工作台实际显示图片', async ({page}) => {
    const headers = await login(page);
    const project = await seedProject(page, headers, '主项目封面');
    const child = await seedProject(page, headers, '子项目封面', project.id);
    const picture = await png(page, 80, 45);
    await openDesigner(page, project);
    await open(page, '子项目');
    await page.locator('.sub-project-item').filter({hasText: child.name}).click();
    await expect(renderedLayer(page, designer, titleLayer)).toHaveText(child.name);

    let uploads = 0;
    page.on('request', request => {
        if (new URL(request.url()).pathname === coverEndpoint) uploads++;
    });
    const dialog = await openCover(page);
    const input = dialog.locator('input[type=file]');
    const submit = dialog.getByRole('button', {name: '保存封面', exact: true});
    await expect(submit).toBeDisabled();
    await input.setInputFiles(picture);
    await expectDecodedImage(dialog.getByRole('img', {name: '封面预览'}), [80, 45]);
    await dialog.getByRole('button', {name: '移除', exact: true}).click();
    await expect(submit).toBeDisabled();
    await input.setInputFiles(picture);
    await dialog.getByRole('button', {name: '取消', exact: true}).click();
    await expect(dialog).toHaveCount(0);
    expect(uploads).toBe(0);

    await openCover(page);
    await expect(submit).toBeDisabled();
    await input.setInputFiles(picture);
    const url = await submitCover(page, dialog);
    expect(uploads).toBe(1);
    expect((await getProject(page, headers, project))?.cover).toBe(url.split('/static/covers/').pop());
    expect((await getProject(page, headers, child))?.cover ?? null).toBeNull();
    await expectStoredCover(page, project.id, url, picture);
    await openProjectList(page, project.name);
    const cardImage = projectCard(page, project.name).locator('.project-item-cover img');
    await expect(cardImage).toHaveAttribute('src', url);
    await expectDecodedImage(cardImage, [80, 45]);
});

test('复制项目后分别替换原件与副本的封面，最后一处引用解除后旧图片才被清理', async ({page}) => {
    const headers = await login(page);
    const source = await seedProject(page, headers, '复制封面');
    const initial = await png(page, 64, 36);
    const replacement = await png(page, 96, 54);
    const copyImage = await png(page, 128, 72);
    const initialUrl = await responseData<string>(await uploadCover(page, headers, source, initial));
    await openProjectList(page, source.name);
    await projectMenu(page, source, '复制');
    const copied = page.waitForResponse(response => new URL(response.url()).pathname === `/api/project/copy/${source.id}`);
    await confirmation(page, '克隆项目').getByRole('button', {name: '确认', exact: true}).click();
    const clone: Project = {id: await responseData<string>(await copied), name: `${source.name} - 副本`};
    expect(clone.id).toMatch(/^\d+$/);
    expect(clone.id).not.toBe(source.id);
    const cloneCard = projectCard(page, clone.name).locator('.project-item-cover img');
    await expectDecodedImage(cloneCard, [64, 36]);

    await projectCard(page, source.name).getByRole('button', {name: '编辑', exact: true}).click();
    await expect(renderedLayer(page, designer, titleLayer)).toHaveText(source.name);
    const dialog = await openCover(page);
    await dialog.locator('input[type=file]').setInputFiles(replacement);
    const replacementUrl = await submitCover(page, dialog);
    expect(replacementUrl).not.toBe(initialUrl);
    await expectStoredCover(page, source.id, replacementUrl, replacement);
    await expectStoredCover(page, clone.id, initialUrl, initial);

    await openProjectList(page, source.name);
    await expectDecodedImage(projectCard(page, source.name).locator('.project-item-cover img'), [96, 54]);
    await expectDecodedImage(cloneCard, [64, 36]);
    const copiedCanvas = page.waitForEvent('popup');
    await projectCard(page, clone.name).getByRole('button', {name: '预览', exact: true}).click();
    const preview = await copiedCanvas;
    try {
        await expect(renderedLayer(preview, '.datavisool-project-view', titleLayer)).toHaveText(source.name);
    } finally {
        await preview.close();
    }
    await projectCard(page, clone.name).getByRole('button', {name: '编辑', exact: true}).click();
    await expect(renderedLayer(page, designer, titleLayer)).toHaveText(source.name);
    await openCover(page);
    await dialog.locator('input[type=file]').setInputFiles(copyImage);
    const cloneUrl = await submitCover(page, dialog);
    await expectStoredCover(page, clone.id, cloneUrl, copyImage);
    await expectStoredCover(page, source.id, replacementUrl, replacement);
    await expect.poll(async () => (await page.request.get(initialUrl)).status()).toBe(404);
});

test('损坏的 PNG 和扩展名不匹配的图片被后端拒绝，项目原封面仍可加载', async ({page}) => {
    const headers = await login(page);
    const project = await seedProject(page, headers, '封面格式校验');
    const initial = await png(page, 72, 40);
    const url = await responseData<string>(await uploadCover(page, headers, project, initial));
    for (const file of [
        {name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('fixture: invalid image bytes')},
        {...initial, name: 'not-a-jpeg.jpg', mimeType: 'image/jpeg'},
    ]) {
        const result = await uploadCover(page, headers, project, file);
        expect((await result.json()).code, file.name).not.toBe(200);
        expect((await getProject(page, headers, project))?.cover).toBe(url.split('/static/covers/').pop());
        await expectStoredCover(page, project.id, url, initial);
    }
});

test('WebP 封面可在编辑器预览并保存，工作台按原格式加载', async ({page}) => {
    const headers = await login(page);
    const project = await seedProject(page, headers, 'WebP封面');
    const image = new URL('../../src/plugins/project-list/assets/project-cover-dashboard.webp', import.meta.url);
    const cover = {name: 'dashboard.webp', mimeType: 'image/webp', buffer: await readFile(image)};
    await openDesigner(page, project);
    const dialog = await openCover(page);
    await dialog.locator('input[type=file]').setInputFiles(cover);
    await expectDecodedImage(dialog.getByRole('img', {name: '封面预览'}));
    const url = await submitCover(page, dialog);
    expect(url).toMatch(/\.webp$/);
    await expectStoredCover(page, project.id, url, cover);
    await openProjectList(page, project.name);
    await expectDecodedImage(projectCard(page, project.name).locator('.project-item-cover img'));
});

test('封面写入遇到真实数据库错误时回滚新文件，原封面保留并可重试', async ({page}) => {
    const query = isolatedMysqlQuery();
    test.skip(!localMysqlEnabled || !query, '需要本机隔离 MySQL 与封面目录验证实际写入回滚');
    if (!query) return;
    const headers = await login(page);
    const project = await seedProject(page, headers, '封面回滚');
    const initial = await png(page, 84, 48);
    const replacement = await png(page, 108, 60);
    const initialUrl = await responseData<string>(await uploadCover(page, headers, project, initial));
    const trigger = `cover_rollback_${project.id}`;
    const coverDir = join(process.env.DATAVISOOL_TEST_RESOURCE_ROOT!, 'static', 'covers');
    const hasReplacementBytes = async () => {
        const files = await readdir(coverDir, {withFileTypes: true, recursive: true});
        for (const file of files) {
            if (!file.isFile()) continue;
            const content = await readFile(join(file.parentPath, file.name)).catch((error: NodeJS.ErrnoException) => {
                if (error.code === 'ENOENT') return undefined;
                throw error;
            });
            if (content?.equals(replacement.buffer)) return true;
        }
        return false;
    };
    expect(await hasReplacementBytes()).toBe(false);
    await openDesigner(page, project);
    const dialog = await openCover(page);
    const input = dialog.locator('input[type=file]');
    await input.setInputFiles(replacement);
    await expectDecodedImage(dialog.getByRole('img', {name: '封面预览'}), [108, 60]);

    query(`DELIMITER $$
CREATE TRIGGER ${trigger} BEFORE UPDATE ON project FOR EACH ROW
BEGIN
    IF OLD.id = ${project.id} AND NOT (NEW.cover <=> OLD.cover) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'E2E cover update rollback';
    END IF;
END$$
DELIMITER ;`);
    try {
        let allowWrite: () => void = () => {};
        const gate = new Promise<void>(resolve => { allowWrite = resolve; });
        await page.route(`**${coverEndpoint}`, async route => {
            await gate;
            await route.continue();
        }, {times: 1});
        const sent = page.waitForRequest(request => new URL(request.url()).pathname === coverEndpoint);
        const denied = waitForCover(page);
        try {
            await dialog.getByRole('button', {name: '保存封面', exact: true}).click();
            await sent;
            await expect.soft(input).toBeDisabled({timeout: 2000});
            await expect.soft(dialog.getByRole('button', {name: '移除', exact: true})).toBeDisabled({timeout: 2000});
        } finally {
            allowWrite();
        }
        expect((await (await denied).json()).code).not.toBe(200);
        await expect(page.getByText('封面生成失败！', {exact: true})).toBeVisible();
        await expect(dialog.locator('.cover-file-name')).toHaveText(replacement.name);
        expect((await getProject(page, headers, project))?.cover).toBe(initialUrl.split('/static/covers/').pop());
        await expectStoredCover(page, project.id, initialUrl, initial);
        expect(await hasReplacementBytes()).toBe(false);
    } finally {
        query(`DROP TRIGGER IF EXISTS ${trigger}`);
    }

    const url = await submitCover(page, dialog);
    await expectStoredCover(page, project.id, url, replacement);
    await expect.poll(async () => (await page.request.get(initialUrl)).status()).toBe(404);
});

test('复制失败可重试，确认等待期间的重复点击只创建一个副本，删除失败后可直接重试', async ({page}) => {
    const headers = await login(page);
    const project = await seedProject(page, headers, '项目操作重试');
    await openProjectList(page, project.name);
    await projectMenu(page, project, '复制');
    const cloneDialog = confirmation(page, '克隆项目');
    const confirm = cloneDialog.getByRole('button', {name: '确认', exact: true});
    const copyPath = `/api/project/copy/${project.id}`;
    await page.route(`**${copyPath}`, route => route.fulfill({json: {code: 200, msg: '', data: null}}), {times: 1});
    await confirm.click();
    await expect(page.getByText('克隆失败', {exact: true})).toBeVisible();
    await expect(cloneDialog).toBeVisible();

    let releaseResponse: () => void = () => {};
    const gate = new Promise<void>(resolve => { releaseResponse = resolve; });
    const sent = page.waitForRequest(request => new URL(request.url()).pathname === copyPath);
    const copy = page.waitForResponse(response => new URL(response.url()).pathname === copyPath && response.status() === 200);
    let requests = 0;
    await page.route(`**${copyPath}`, async route => {
        requests++;
        await gate;
        await route.continue();
    });
    try {
        await confirm.click();
        await sent;
        await expect.soft(confirm).toBeDisabled({timeout: 2200});
        await confirm.evaluate((button: HTMLButtonElement) => button.click());
    } finally {
        releaseResponse();
    }
    const cloneId = await responseData<string>(await copy);
    expect(cloneId).toMatch(/^\d+$/);
    expect(requests).toBe(1);
    const clone = {id: cloneId, name: `${project.name} - 副本`};
    await expect(projectCard(page, clone.name)).toHaveCount(1);
    await expect(cloneDialog).toHaveCount(0);

    const deletePath = `/api/project/del/${clone.id}`;
    await page.route(`**${deletePath}`, route => route.fulfill({json: {code: 200, msg: '', data: false}}), {times: 1});
    await projectMenu(page, clone, '删除');
    const deleteDialog = confirmation(page, '删除确认');
    const remove = deleteDialog.getByRole('button', {name: '确认', exact: true});
    await remove.click();
    await expect(page.getByText('删除失败', {exact: true})).toBeVisible();
    await expect(deleteDialog).toBeVisible();
    await expect(projectCard(page, clone.name)).toBeVisible();
    const removed = page.waitForResponse(response => new URL(response.url()).pathname === deletePath);
    await remove.click();
    expect(await responseData<boolean>(await removed)).toBe(true);
    await expect(projectCard(page, clone.name)).toHaveCount(0);
    await expect(projectCard(page, project.name)).toHaveCount(1);
});
