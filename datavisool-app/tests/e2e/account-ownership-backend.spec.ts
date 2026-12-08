/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test, type APIResponse, type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {editor, login, save, setup, uploadImage} from './editor-dock/support';
import {glb} from './fixtures/triangle-model';

setup();

type Auth = Awaited<ReturnType<typeof login>>;
const blankProject = JSON.stringify({canvasManager: {width: 1920, height: 1080}});

async function result(response: Promise<APIResponse>) {
    const received = await response;
    expect(received.ok()).toBe(true);
    return received.json();
}

async function createUser(page: Page, headers: Auth) {
    const username = `e2e_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    const password = `Account-${randomUUID()}-3!`;
    const response = await result(page.request.post('/api/user/create', {headers, data: {username, password, name: username}}));
    expect(response).toMatchObject({code: 200});
    expect(String(response.data)).toMatch(/^\d+$/);
    return {username, password};
}

test('访客、普通用户、资源所有者和系统管理员访问各自权限内的工作台数据', async ({page, browser, baseURL}) => {
    const admin = await login(page);
    const ownerAccount = await createUser(page, admin);
    const otherAccount = await createUser(page, admin);
    const ownerContext = await browser.newContext({baseURL});
    const otherContext = await browser.newContext({baseURL});
    try {
        const ownerPage = await ownerContext.newPage();
        const otherPage = await otherContext.newPage();
        const [owner, other] = await Promise.all([login(ownerPage, ownerAccount), login(otherPage, otherAccount)]);
        const name = `所有权 ${randomUUID()}`;
        const project = await result(page.request.post('/api/project/create', {headers: owner, data: {name, dataJson: blankProject}}));
        expect(project).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});
        const projectId = project.data as string;
        const apiUrl = 'https://example.test/owner-data';
        expect(await result(page.request.post('/api/commonApi/create', {
            headers: owner, data: {name, method: 'GET', url: apiUrl},
        }))).toMatchObject({code: 200, data: expect.anything()});
        const release = await result(page.request.post('/api/release/release', {
            headers: owner, data: {projectId, releaseType: 'INCREMENT', dependencies: [{id: projectId, name, projectJson: blankProject}]},
        }));
        expect(release).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});
        const releaseId = release.data as string;

        const filter = {current: 1, size: 10, searchValue: name};
        for (const path of ['/api/project/pageList', '/api/commonApi/pageList', '/api/release/pageList']) {
            await test.step(`${path} 区分访客、资源所有者和其他用户`, async () => {
                expect(await result(page.request.post(path, {data: filter}))).toMatchObject({code: 10002});
                expect(await result(page.request.post(path, {headers: owner, data: filter})))
                    .toMatchObject({code: 200, data: {records: [{name}]}});
                expect(await result(page.request.post(path, {headers: other, data: filter})))
                    .toMatchObject({code: 200, data: {records: []}});
            });
        }

        const ownerApis = await result(page.request.post('/api/commonApi/pageList', {headers: owner, data: filter}));
        const apiId = ownerApis.data.records[0].id as string;
        expect(apiId).toMatch(/^\d+$/);
        for (const property of ['Info', 'Data']) {
            const path = `/api/project/getProject${property}/${projectId}`;
            expect(await result(page.request.get(path, {headers: other}))).toMatchObject({data: null});
            expect(await result(page.request.get(path, {headers: admin}))).toMatchObject({code: 200, data: {id: projectId, name}});
        }
        expect(await result(page.request.get(`/api/project/copy/${projectId}`, {headers: other}))).toMatchObject({data: null});
        expect(await result(page.request.get(`/api/project/del/${projectId}`, {headers: other}))).toMatchObject({data: false});
        expect(await result(page.request.post('/api/project/update', {
            headers: other, data: {id: projectId, name: '跨账号测试修改'},
        }))).toMatchObject({data: false});
        expect(await result(page.request.get(`/api/project/getProjectData/${projectId}`, {headers: owner})))
            .toMatchObject({code: 200, data: {name, dataJson: blankProject}});

        for (const headers of [other, admin]) {
            expect(await result(page.request.get(`/api/commonApi/getCommonApi/${apiId}`, {headers}))).toMatchObject({data: null});
            expect(await result(page.request.get(`/api/commonApi/copy/${apiId}`, {headers}))).toMatchObject({data: false});
            expect(await result(page.request.post('/api/commonApi/update', {headers, data: {id: apiId, name: '跨账号测试修改'}})))
                .toMatchObject({data: false});
            expect(await result(page.request.post('/api/commonApi/batchDel', {headers, data: [apiId]}))).toMatchObject({data: false});
        }
        expect(await result(page.request.get(`/api/commonApi/getCommonApi/${apiId}`, {headers: owner})))
            .toMatchObject({code: 200, data: {name, url: apiUrl}});

        expect(await result(page.request.post('/api/release/update', {headers: other, data: {id: releaseId, state: 0}})))
            .toMatchObject({data: false});
        expect(await result(page.request.post('/api/release/batchDel', {headers: other, data: [releaseId]}))).toMatchObject({data: false});
        expect(await result(page.request.post('/api/release/getReleaseData', {data: {id: releaseId}})))
            .toMatchObject({code: 200, data: {name}});

        expect(await result(page.request.post('/api/user/pageList', {headers: other, data: {searchValue: ownerAccount.username}})))
            .toMatchObject({code: 10003});
        expect(await result(page.request.post('/api/user/pageList', {headers: admin, data: {searchValue: ownerAccount.username}})))
            .toMatchObject({code: 200, data: {records: [{username: ownerAccount.username}]}});
        expect(await result(page.request.get('/api/app-plugins', {headers: other}))).toMatchObject({code: 10003});
        expect(await result(page.request.get('/api/app-plugins', {headers: admin}))).toMatchObject({code: 200, data: expect.any(Array)});
        expect(await result(page.request.get('/api/app-plugins/enabled'))).toMatchObject({code: 200, data: expect.any(Array)});
        await expect(otherPage.getByText('用户管理', {exact: true})).toHaveCount(0);
        const denied = otherPage.waitForResponse(response => new URL(response.url()).pathname === '/api/user/pageList');
        await otherPage.goto('/home/user');
        const deniedBody = await (await denied).json();
        expect(deniedBody.code).toBe(10003);
        expect(deniedBody.data).toBeFalsy();
        await expect(otherPage.getByText(ownerAccount.username, {exact: true})).toHaveCount(0);
    } finally {
        await Promise.all([ownerContext.close(), otherContext.close()]);
    }
});

test('编辑期间会话失效，保存被拒绝，重新登录后可打开上次保存的版本', async ({page}) => {
    await page.clock.install();
    const {id, headers} = await editor(page);
    const canvas = page.locator('#designer-ds-content');
    await page.getByRole('button', {name: '添加基础文本'}).click();
    await expect(canvas.locator('.base-text-component')).toHaveCount(1);
    await save(page);
    await page.getByRole('button', {name: '添加基础文本'}).click();
    await expect(canvas.locator('.base-text-component')).toHaveCount(2);
    await page.clock.fastForward(5_100); // Let the editor accept the next manual save.

    // Invalidates the browser's current session without navigating away from the open editor.
    expect(await result(page.request.post('/api/authenticate/logout', {headers}))).toMatchObject({code: 200});
    const rejected = page.waitForResponse(response => new URL(response.url()).pathname === '/api/project/update', {timeout: 10_000});
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '保存项目'}).click();
    const rejection = await (await rejected).json();
    expect(rejection.code).toBe(10002);
    expect(rejection.data).toBeFalsy();
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    expect(await page.evaluate(() => localStorage.getItem('DATAVISOOL_USER_INFO'))).toBeNull();

    await login(page);
    await page.goto(`/designer?id=${id}`);
    await expect(canvas.locator('.base-text-component')).toHaveCount(1);
    await page.getByRole('button', {name: '添加基础色块'}).click();
    await save(page);
    await page.reload();
    await expect(canvas.locator('.base-text-component')).toHaveCount(1);
    await expect(canvas.locator('[data-type="BaseColorBlock"]')).toHaveCount(1);
});

test('上传资源和远程脚本按账号隔离，模型和视频拒绝混有他人记录的批量删除', async ({page, browser, baseURL}) => {
    const admin = await login(page);
    const ownerAccount = await createUser(page, admin);
    const otherAccount = await createUser(page, admin);
    const ownerContext = await browser.newContext({baseURL});
    const otherContext = await browser.newContext({baseURL});
    try {
        const [owner, other] = await Promise.all([
            ownerContext.newPage().then(tab => login(tab, ownerAccount)),
            otherContext.newPage().then(tab => login(tab, otherAccount)),
        ]);
        const prefix = `ownership-${randomUUID()}`;
        const resources = new URL('../../../测试资源/', import.meta.url);
        const cases = [
            {label: '字体', path: '/api/font', extension: '.ttf', list: 'pageList', get: 'getFont', remove: 'batchDel',
                create: {operation: 'upload', field: 'fontFile', mimeType: 'font/ttf', buffer: await readFile(new URL('bea6c59f2bcb4a4e8e0bdb8a89c64e1f.ttf', resources))}},
            {label: '视频', path: '/api/video', extension: '.mov', list: 'page', get: 'get', remove: 'batchDelete',
                create: {operation: 'upload', field: 'files', mimeType: 'video/quicktime', buffer: await readFile(new URL('录屏2026-10-29 14.05.48.mov', resources))}, mixedBatch: true},
            {label: '3D 模型', path: '/api/model', extension: '.glb', list: 'page', get: 'get', remove: 'batchDelete',
                create: {operation: 'upload', field: 'files', mimeType: 'model/gltf-binary', buffer: glb}, mixedBatch: true},
            {label: '远程脚本', path: '/api/dynamicScript', extension: '.js', list: 'pageList', get: 'getDynamicScript', remove: 'batchDel',
                create: {operation: 'saveOrUpdate'}},
        ];

        for (const fixture of cases) {
            await test.step(fixture.label, async () => {
                const {field, buffer, mimeType, operation} = fixture.create;
                const created = await result(page.request.post(`${fixture.path}/${operation}`, {
                    headers: owner, multipart: field && buffer && mimeType ? {
                        [field]: {name: prefix + fixture.extension, mimeType, buffer},
                    } : {type: 'REMOTE', name: prefix + fixture.extension, url: `https://example.test/${prefix}.js`},
                }));
                expect(created.code).toBe(200);

                const list = (headers: Auth) => result(page.request.post(`${fixture.path}/${fixture.list}`, {headers, data: {searchValue: prefix}}));
                const owned = await list(owner);
                expect(owned).toMatchObject({code: 200, data: {total: 1}});
                const {id, name} = owned.data.records[0];
                expect(String(id)).toMatch(/^\d+$/);
                expect(name).toContain(prefix);
                const read = (headers: Auth) => result(page.request.get(`${fixture.path}/${fixture.get}/${id}`, {headers}));
                for (const headers of [other, admin]) {
                    expect(await list(headers)).toMatchObject({code: 200, data: {total: 0}});
                    expect((await read(headers)).data).toBeNull();
                    const rename = await result(page.request.post(`${fixture.path}/update`, {
                        headers, data: {id, name: '不可越权重命名'},
                    }));
                    const denied = await result(page.request.post(`${fixture.path}/${fixture.remove}`, {headers, data: [String(id)]}));
                    if (fixture.mixedBatch) {
                        expect(rename).toMatchObject({code: 10004, data: null});
                        expect(denied.code).toBe(10003);
                    } else {
                        expect(rename).toMatchObject({code: 200, data: false});
                        expect(denied).toMatchObject({code: 200, data: false});
                    }
                }
                expect(await read(owner)).toMatchObject({code: 200, data: {id, name}});

                if (fixture.mixedBatch && buffer && mimeType) {
                    const second = await result(page.request.post(`${fixture.path}/upload`, {headers: other, multipart: {
                        files: {name: `other-${prefix}${fixture.extension}`, mimeType, buffer},
                    }}));
                    expect(second.code).toBe(200);
                    const otherId = second.data[0].id;
                    expect(String(otherId)).toMatch(/^\d+$/);
                    const mixed = await result(page.request.post(`${fixture.path}/${fixture.remove}`, {headers: owner, data: [String(id), String(otherId)]}));
                    expect(mixed.code).toBe(10003);
                    expect(await read(owner)).toMatchObject({code: 200, data: {id, name}});
                    expect(await result(page.request.get(`${fixture.path}/${fixture.get}/${otherId}`, {headers: other})))
                        .toMatchObject({code: 200, data: {id: otherId}});
                }
            });
        }

        await test.step('图片', async () => {
            const image = await uploadImage(page, owner, `${prefix}.png`);
            const listImages = (headers: Auth) => result(page.request.get('/api/image/getUserUploadedImageList', {headers}));
            expect(image).toMatch(/^\/static\/images\//);
            const initial = await listImages(owner);
            expect(initial).toMatchObject({code: 200, data: [{name: `${prefix}.png`}]});
            const {id} = initial.data[0];
            for (const headers of [other, admin]) {
                expect((await listImages(headers)).data).not.toContainEqual(expect.objectContaining({id}));
                expect(await result(page.request.get(`/api/image/del/${id}`, {headers}))).toMatchObject({code: 200, data: false});
            }
            expect(await listImages(owner)).toMatchObject({code: 200, data: [{id, name: `${prefix}.png`}]});
        });
    } finally {
        await Promise.all([ownerContext.close(), otherContext.close()]);
    }
});

test('两个会话同时保存主项目和子项目，互不覆盖各自的画布', async ({page, browser, baseURL}) => {
    const main = await editor(page);
    const child = await result(page.request.post('/api/project/createSubProject', {headers: main.headers, data: {
        pid: main.id, name: '并行保存的子项目', dataJson: blankProject,
    }}));
    expect(child).toMatchObject({code: 200, data: expect.stringMatching(/^\d+$/)});

    const anotherSession = await browser.newContext({baseURL});
    try {
        const subEditor = await anotherSession.newPage();
        const secondAuth = await login(subEditor);
        expect(secondAuth.Authorization).not.toBe(main.headers.Authorization);
        await subEditor.goto(`/designer?id=${child.data}`);
        const mainCanvas = page.locator('#designer-ds-content');
        const childCanvas = subEditor.locator('#designer-ds-content');
        await Promise.all([
            page.getByRole('button', {name: '添加基础文本'}).click(),
            subEditor.getByRole('button', {name: '添加基础色块'}).click(),
        ]);
        await expect(mainCanvas.locator('[data-type="BaseText"]')).toHaveCount(1);
        await expect(childCanvas.locator('[data-type="BaseColorBlock"]')).toHaveCount(1);

        const mainRequest = page.waitForRequest(request => new URL(request.url()).pathname === '/api/project/update');
        const childRequest = subEditor.waitForRequest(request => new URL(request.url()).pathname === '/api/project/update');
        await Promise.all([save(page), save(subEditor)]);
        expect((await mainRequest).postDataJSON()).toMatchObject({id: main.id});
        expect((await childRequest).postDataJSON()).toMatchObject({id: child.data});
        await Promise.all([page.reload(), subEditor.reload()]);
        await expect(mainCanvas.locator('[data-type="BaseText"]')).toHaveCount(1);
        await expect(childCanvas.locator('[data-type="BaseColorBlock"]')).toHaveCount(1);
        await expect(mainCanvas.locator('[data-type="BaseColorBlock"]')).toHaveCount(0);
        await expect(childCanvas.locator('[data-type="BaseText"]')).toHaveCount(0);
    } finally {
        await anotherSession.close();
    }
});

test('两个会话同时保存同一项目，重开时读取一份完整画布', async ({page, browser, baseURL}) => {
    const {id} = await editor(page);
    const anotherSession = await browser.newContext({baseURL});
    try {
        const second = await anotherSession.newPage();
        await login(second);
        await second.goto(`/designer?id=${id}`);
        await Promise.all([
            page.getByRole('button', {name: '添加基础文本'}).click(),
            second.getByRole('button', {name: '添加基础色块'}).click(),
        ]);
        const firstCanvas = page.locator('#designer-ds-content');
        const secondCanvas = second.locator('#designer-ds-content');
        await expect(firstCanvas.locator('[data-type="BaseText"]')).toHaveCount(1);
        await expect(secondCanvas.locator('[data-type="BaseColorBlock"]')).toHaveCount(1);

        await Promise.all([save(page), save(second)]);
        await Promise.all([page.reload(), second.reload()]);
        const layerSelector = '[data-type="BaseText"], [data-type="BaseColorBlock"]';
        const firstLayers = firstCanvas.locator(layerSelector);
        const secondLayers = secondCanvas.locator(layerSelector);
        await expect(firstLayers).toHaveCount(1);
        await expect(secondLayers).toHaveCount(1);
        const loadedType = await firstLayers.getAttribute('data-type');
        expect(['BaseText', 'BaseColorBlock']).toContain(loadedType);
        await expect(secondLayers).toHaveAttribute('data-type', loadedType!);
    } finally {
        await anotherSession.close();
    }
});
