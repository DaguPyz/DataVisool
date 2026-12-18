/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test, type APIResponse, type Page} from '@playwright/test';
import {zipSync, strToU8, unzipSync, strFromU8} from 'fflate';
import {login} from './editor-dock/support';
import {randomUUID} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {encryptApiPayload} from './fixtures/encrypted-api-payload';

const url = process.env.DATAVISOOL_E2E_APP_URL;
const mode = process.env.DATAVISOOL_ASSET_PHASE;
const fixture = process.env.DATAVISOOL_ASSET_FIXTURE || '';
const mixedFixture = fixture.replace(/legacy\.json$/, 'mixed.json');
const password = process.env.DATAVISOOL_E2E_PASSWORD;
const image = {name: 'test.png', mimeType: 'image/png', buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a9sAAAAASUVORK5CYII=', 'base64')};
test.skip(!url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) || process.env.DATAVISOOL_E2E_ALLOW_WRITES !== 'isolated'
    || !password || !mode || !/^\/(?:private\/)?tmp\/datavisool-assets\.[\w-]+\/(my|pg)\/legacy\.json$/.test(fixture),
    '仅在独立的本地升级测试库执行');
test.use({locale: 'zh-CN', trace: 'off', screenshot: 'off', video: 'off'});
test.setTimeout(90000);

async function data<T>(response: Promise<APIResponse>): Promise<T> {
    const result = await response;
    expect(result.ok(), result.url()).toBeTruthy();
    const body = await result.json();
    expect(body.code, result.url() + ' ' + body.msg).toBe(200);
    return body.data;
}

async function signIn(page: Page, username: string) {
    const payload = {username, password: await encryptApiPayload(page, password!)};
    const login = await data<{token:string}>(page.request.post('/api/authenticate/login', {data: payload}));
    return {Authorization: 'Bearer ' + login.token};
}

async function account(page: Page) {
    const admin = await signIn(page, 'admin');
    const username = 'asset' + randomUUID().slice(0, 8);
    const user = await encryptApiPayload(page, {username, name: username, password});
    await data(page.request.post('/api/user/createEncrypted', {headers: admin, data: user}));
    return {username, headers: await signIn(page, username)};
}

function canvas(path: string) {
    return {canvasManager: {width: 640, height: 360, adaptationType: 'none'}, layerManager: {
        layerHeader: 'img', layerTail: 'img',
        layerConfigs: {img: {id: 'img', type: 'BaseImage', name: '测试图片', x: 0, y: 0, width: 120, height: 90, order: 1}},
        elemConfigs: {img: {base: {id: 'img', type: 'BaseImage', name: '测试图片'}, style: {localUrl: path},
            data: {sourceType: 'static', staticData: {value: path}, value: path}}},
    }};
}

const datedImage = /^\/static\/images\/\d{4}\/\d{2}\/\d{2}\/[0-9a-f-]+\.png$/;
const imageKey = (path: string) => path.split('/static/images/').pop()!;

async function createRelease(page: Page) {
    const {username, headers} = await account(page);
    const file = await data<string>(page.request.post('/api/image/upload', {headers, multipart: {file: image}}));
    if (mode !== 'seed') expect(file).toMatch(datedImage);
    const projectJson = JSON.stringify(canvas(file));
    const id = await data<string>(page.request.post('/api/project/create', {headers, data: {name: username, dataJson: projectJson}}));
    const dependencies = [{id, name: username, images: [imageKey(file)], projectJson}];
    async function publish(protectedPage: boolean) {
        return data<string>(page.request.post('/api/release/release', {headers, data: {
            projectId: id, dependencies, releaseType: 'INCREMENT', encrypt: protectedPage, expirationDate: 7,
            password: protectedPage ? await encryptApiPayload(page, 'asset-access') : null,
        }}));
    }
    return {file, username, id, open: await publish(false), locked: await publish(true)};
}

async function released(page: Page, id: string, secret?: string) {
    const result = await data<{dataJson:string}>(page.request.post('/api/release/getReleaseData', {data: {
        id, password: secret ? await encryptApiPayload(page, secret) : null,
    }}));
    const bundle = JSON.parse(result.dataJson);
    const resource = JSON.parse(bundle.projectJson).layerManager.elemConfigs.img.style.localUrl as string;
    expect(resource).toContain('/api/release/assets/' + id + '/');
    return resource;
}

test('旧版创建两次发布，保存原始链接供升级验证', async ({page}) => {
    test.skip(mode !== 'seed');
    const legacy = await createRelease(page);
    expect(await (await page.request.get(legacy.file)).body()).toEqual(image.buffer);
    writeFileSync(fixture, JSON.stringify(legacy), {flag: 'wx'});
});

test('升级后私有地址隔离，原公开及加密发布链接仍可读取同一文件', async ({page, browser}) => {
    test.skip(mode !== 'all' && mode !== 'verify');
    const original = JSON.parse(readFileSync(fixture, 'utf8'));
    expect((await page.request.get(original.file)).status()).toBe(401);
    const open = await released(page, original.open);
    expect(await (await page.request.get(open)).body()).toEqual(image.buffer);
    const locked = await released(page, original.locked, 'asset-access');
    expect(await (await page.request.get(locked)).body()).toEqual(image.buffer);
    const other = await browser.newPage({baseURL: url});
    try {
        expect((await other.request.get(locked)).status()).toBe(404);
        await account(other);
        expect((await other.request.get(original.file)).status()).toBe(404);
        expect((await other.request.get(locked)).status()).toBe(404);
        expect((await other.request.get(open)).status()).toBe(200);
    } finally { await other.close(); }
    const headers = await signIn(page, original.username);
    expect(await (await page.request.get(original.file)).body()).toEqual(image.buffer);
    await data(page.request.post('/api/authenticate/logout', {headers}));
    expect((await page.request.get(original.file)).status()).toBe(401);
});

function mixedImagePaths(json: string): [string, string] {
    const config = JSON.parse(json);
    return [config.layerManager.elemConfigs.img.style.localUrl, config.canvasManager.assetDependencies.badge];
}

async function publishedImages(page: Page, release: string) {
    const published = await data<{dataJson: string}>(page.request.post('/api/release/getReleaseData', {data: {id: release}}));
    const urls = mixedImagePaths(JSON.parse(published.dataJson).projectJson);
    expect(urls[0]).not.toBe(urls[1]);
    for (const url of urls) expect(url).toContain('/api/release/assets/' + release + '/');
    return urls;
}

async function verifyMixedImages(page: Page, [legacy, current]: [string, string], png: string) {
    expect(await (await page.request.get(legacy)).body()).toEqual(image.buffer);
    expect(await (await page.request.get(current)).body()).toEqual(Buffer.from(png, 'base64'));
}

test('新旧图片可混合发布和导出，重新导入只为副本生成日期路径', async ({page}) => {
    test.skip(mode !== 'all' && mode !== 'verify');
    const original = JSON.parse(readFileSync(fixture, 'utf8'));
    const api = page.request;
    const headers = await signIn(page, original.username);
    const png = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 1;
        return canvas.toDataURL('image/png').split(',')[1];
    });
    const newImage = {...image, buffer: Buffer.from(png, 'base64')};
    const file = await data<string>(api.post('/api/image/upload', {headers, multipart: {file: newImage}}));
    expect(original.file).toMatch(/^\/static\/images\/[^/]+\.png$/);
    expect(file).toMatch(datedImage);
    const screen = canvas(original.file);
    const projectJson = JSON.stringify({...screen, canvasManager: {...screen.canvasManager, assetDependencies: {badge: file}}});
    const create = (name: string) => data<string>(api.post('/api/project/create', {headers, data: {name, dataJson: projectJson}}));
    const id = await create('mixed-' + randomUUID().slice(0, 8));
    const dependency = {id, name: 'mixed', projectJson, images: [original.file, file].map(imageKey)};
    const release = await data<string>(api.post('/api/release/release', {headers, data: {
        projectId: id, dependencies: [dependency], releaseType: 'INCREMENT', encrypt: false,
    }}));
    await verifyMixedImages(page, await publishedImages(page, release), png);
    const exported = await api.post('/api/export/exportProject', {headers, data: dependency});
    const bytes = await exported.body();
    const files = unzipSync(new Uint8Array(bytes));
    const manifest = JSON.parse(strFromU8(files['manifest.json']));
    expect(manifest.assets.images).toHaveLength(2);
    const images = manifest.assets.images.map((item: {blob: string}) => Buffer.from(files[item.blob]));
    expect(images).toEqual(expect.arrayContaining([image.buffer, newImage.buffer]));
    const target = await create('copy-' + randomUUID().slice(0, 8));
    await data(api.post('/api/import/importProject', {headers, multipart: {
        projectId: target, file: {name: 'project.zip', mimeType: 'application/zip', buffer: bytes},
    }}));
    const readPaths = async (project: string) => mixedImagePaths((await data<{dataJson: string}>(
        api.get('/api/project/getProjectData/' + project, {headers}))).dataJson);
    const imported = await readPaths(target);
    expect(await readPaths(id)).toEqual([original.file, file]);
    expect(new Set([original.file, file, ...imported]).size).toBe(4);
    for (const path of imported) expect(path).toMatch(datedImage);
    await verifyMixedImages(page, [original.file, file], png);
    await verifyMixedImages(page, imported, png);
    // The restart phase must reopen these exact projects and release without uploading again.
    writeFileSync(mixedFixture, JSON.stringify({id, target, release, file, imported, png}));
});

test('重启后原混合项目、导入副本和发布仍可读取两张不同的图片', async ({page}) => {
    test.skip(mode !== 'restart');
    const original = JSON.parse(readFileSync(fixture, 'utf8'));
    const {id, target, release, file, imported, png} = JSON.parse(readFileSync(mixedFixture, 'utf8'));
    const api = page.request;
    await verifyMixedImages(page, await publishedImages(page, release), png);
    const headers = await signIn(page, original.username);
    for (const [project, expected] of [[id, [original.file, file]], [target, imported]]) {
        const info = await data<{dataJson: string}>(api.get('/api/project/getProjectData/' + project, {headers}));
        const paths = mixedImagePaths(info.dataJson);
        expect(paths).toEqual(expected);
        await verifyMixedImages(page, paths, png);
    }
});

async function reject(response: Promise<APIResponse>) {
    const body = await (await response).json();
    expect(body.code, body.msg).not.toBe(200);
}

test('原公开和加密发布画布均能加载真实图片', async ({page}) => {
    test.skip(mode !== 'all' && mode !== 'lifecycle' && mode !== 'restart');
    await page.clock.install();
    const original = JSON.parse(readFileSync(fixture, 'utf8'));
    for (const id of [original.open, original.locked]) {
        await page.goto('/release/' + Buffer.from(id).toString('base64'));
        if (id === original.locked) {
            await page.locator('input[type=password]').fill('asset-access');
            await page.getByRole('button', {name: '确认'}).click();
        }
        const img = page.locator('.datavisool-project-release img[src*="/api/release/assets/"]').first();
        await expect(img).toBeVisible({timeout: 15000});
        await expect.poll(() => img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(1);
    }
    const response = page.waitForResponse(r => r.url().endsWith('/api/release/access/renew'));
    await page.clock.fastForward(600100);
    const renewed = await response;
    expect(renewed.request().postDataJSON()).toEqual({mainReleaseId: original.locked, contentRevision: 1});
    expect((await renewed.json()).data).toBe(true);
});

test('删除和覆盖只改变相关引用，过时的并发覆盖被拒绝', async ({page}) => {
    test.skip(mode !== 'all' && mode !== 'lifecycle');
    const {username, id, file, open, locked} = await createRelease(page);
    const headers = await signIn(page, username);
    const api = page.request;
    const images = await data<{id:string}[]>(api.get('/api/image/getUserUploadedImageList', {headers}));
    const img = images[0].id;
    const original = await released(page, open);
    const protectedFile = await released(page, locked, 'asset-access');
    const response = await api.get(original);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(response.headers()['cross-origin-resource-policy']).toBe('same-origin');
    expect((await api.head(original)).status()).toBe(200);
    expect((await api.get(original + '.map')).status()).toBe(404);
    expect((await api.get(original.replace('/1/' + open + '/', '/1/' + locked + '/'))).status()).toBe(404);
    if (mode !== 'seed') expect(file).toMatch(datedImage);
    const projectJson = JSON.stringify(canvas(file));
    const template = await data<number>(api.post('/api/template/create', {headers, multipart: {
        name: username, templateJson: projectJson, coverFile: image,
    }}));
    const copy = await data<string>(api.get('/api/project/copy/' + id, {headers}));
    const impact = await data(api.post('/api/assets/impact', {headers, data: {type: 'IMAGE', ids: [img]}}));
    expect(impact).toEqual({projects: 2, templates: 1, releases: 2});
    expect(await data(api.get('/api/image/del/' + img, {headers}))).toBe(true);
    await reject(api.post('/api/project/create', {headers, data: {name: username + '2', dataJson: projectJson}}));
    expect((await api.get(file)).status()).toBe(200);
    expect((await api.get(original)).status()).toBe(200);
    const target = await data<{mainReleaseId:string; contentRevision:number}>(api.get('/api/release/target/' + id, {headers}));
    expect(target.mainReleaseId).toBe(locked);
    const overwrite = (json: string) => api.post('/api/release/release', {headers, data: {
        ...target, projectId: id, releaseType: 'OVERWRITE', encrypt: false, dependencies: [{id, name: username, projectJson: json}],
    }});
    await reject(api.post('/api/release/release', {headers, data: {
        projectId: id, releaseType: 'OVERWRITE', encrypt: false, dependencies: [{id, name: username, projectJson}],
    }}));
    await reject(overwrite(JSON.stringify(canvas('/static/images/missing.png'))));
    expect((await api.get(protectedFile)).status()).toBe(200);
    const concurrent = await Promise.all([overwrite(projectJson), overwrite(projectJson)]);
    const codes = await Promise.all(concurrent.map(async res => (await res.json()).code));
    expect(codes.sort()).toEqual([200, 409]);
    expect((await api.get(protectedFile)).status()).toBe(404);
    const updated = await released(page, locked);
    expect(updated).toContain('/2/');
    await data(api.post('/api/template/batchDel', {headers, data: [template]}));
    for (const project of [id, copy]) await data(api.get('/api/project/del/' + project, {headers}));
    expect((await api.get(file)).status()).toBe(404);
    await data(api.post('/api/release/batchDel', {headers, data: [open]}));
    expect((await api.get(original)).status()).toBe(404);
    expect((await api.get(updated)).status()).toBe(200);
    await data(api.post('/api/release/batchDel', {headers, data: [locked]}));
    expect((await api.get(updated)).status()).toBe(404);
});

test('主发布授权控制引用大屏，改密、停用、恢复和移除子画布立即生效', async ({page, browser}) => {
    test.skip(mode !== 'all' && mode !== 'lifecycle');
    const {username, id, file, locked} = await createRelease(page);
    const headers = await signIn(page, username);
    const api = page.request;
    const root = await data<string>(api.post('/api/project/create', {headers, data: {name: username + 'Main', dataJson: '{}'}}));
    const projectJson = JSON.stringify({layerManager: {elemConfigs: {
        child: {base: {type: 'ScreenReference'}, style: {screenId: '__SCREEN_' + id + '__'}},
    }}});
    const main = await data<string>(api.post('/api/release/release', {headers, data: {
        projectId: root, releaseType: 'INCREMENT', encrypt: true, password: await encryptApiPayload(page, 'first-access'),
        dependencies: [{id: root, name: username, projectJson}, {id, name: 'child', projectJson: JSON.stringify(canvas(file))}],
    }}));
    const snapshot = async (payload: object) => data<{dataJson:string}>(api.post('/api/release/getReleaseData', {data: payload}));
    const bundle = JSON.parse((await snapshot({id: main, password: await encryptApiPayload(page, 'first-access')})).dataJson);
    const child = JSON.parse(bundle.projectJson).layerManager.elemConfigs.child.style.screenId;
    const scope = {mainReleaseId: main, contentRevision: 1};
    const sub = JSON.parse((await snapshot({id: child, ...scope})).dataJson);
    const asset = JSON.parse(sub.projectJson).layerManager.elemConfigs.img.style.localUrl;
    expect(asset).toContain('/' + main + '/1/' + child + '/');
    const visitor = await browser.newPage({baseURL: url});
    try {
        await reject(visitor.request.post('/api/release/getReleaseData', {data: {id: child}}));
        expect((await visitor.request.get(asset)).status()).toBe(404);
    } finally { await visitor.close(); }
    const other = await released(page, locked, 'asset-access');
    expect(await data(api.post('/api/release/access/renew', {data: scope}))).toBe(true);
    expect((await api.get(asset)).status()).toBe(200);
    await reject(api.post('/api/release/getReleaseData', {data: {id: child, ...scope, mainReleaseId: locked}}));
    const update = (changes: object) => data(api.post('/api/release/update', {headers, data: {id: main, ...changes}}));
    await update({password: await encryptApiPayload(page, 'second-access')});
    expect((await api.get(asset)).status()).toBe(404);
    expect((await api.get(other)).status()).toBe(200);
    await snapshot({id: main, password: await encryptApiPayload(page, 'second-access')});
    await update({state: 0});
    expect((await api.get(asset)).status()).toBe(404);
    await update({state: 1});
    expect((await api.get(asset)).status()).toBe(404);
    await snapshot({id: main, password: await encryptApiPayload(page, 'second-access')});
    expect((await api.get(asset)).status()).toBe(200);
    await data(api.post('/api/release/release', {headers, data: {
        ...scope, projectId: root, releaseType: 'OVERWRITE', encrypt: false,
        dependencies: [{id: root, name: username, projectJson: '{}'}],
    }}));
    await reject(api.post('/api/release/getReleaseData', {data: {id: child}}));
    expect((await api.get(asset)).status()).toBe(404);
});

type Asset = {id: string; url: string; name: string};
const archive = (files: Record<string, Uint8Array>) => ({
    name: 'asset.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(files)),
});

test('真实媒体、包成员、封面、跨账号、分段播放和字体替换', async ({page, browser}) => {
    test.skip(mode !== 'all' && mode !== 'media');
    const {headers, username} = await account(page);
    const api = page.request;
    const fontFile = {
        name: 'AssetFont.ttf', mimeType: 'font/ttf',
        buffer: readFileSync(process.env.DATAVISOOL_ASSET_FONT || '../测试资源/bea6c59f2bcb4a4e8e0bdb8a89c64e1f.ttf'),
    };
    const videoFile = {name: 'clip.mp4', mimeType: 'video/mp4', buffer: readFileSync(fixture.replace(/(my|pg)\/legacy.json$/, 'clip.mp4'))};
    const upload = (path: string, multipart: Record<string, string | typeof image>) =>
        api.post('/api/' + path, {headers, multipart});
    await data(upload('font/upload', {fontFile}));
    const [font] = await data<Asset[]>(api.get('/api/font/list', {headers}));
    const [video] = await data<Asset[]>(upload('video/upload', {files: videoFile}));
    const [model] = await data<Asset[]>(upload('model/upload', {files: archive({
        'world.gltf': strToU8(JSON.stringify({asset: {version: '2.0'}, images: [{uri: 'textures/tex.png'}]})),
        'textures/tex.png': image.buffer,
    })}));
    await data(upload('remote/component/upload', {componentFile: archive({
        'index.js': strToU8('window.dvTestComponent=true;'), 'chunks/other.js': strToU8('window.dvTestChunk=true;'),
        'index.js.map': strToU8('{}'), 'notes.md': strToU8('internal'),
    })}));
    const [component] = await data<Asset[]>(api.get('/api/remote/component/list', {headers}));
    await data(upload('dynamicScript/saveOrUpdate', {type: 'LOCAL', name: 'test', scriptFile: {
        name: 'test.js', mimeType: 'text/javascript', buffer: Buffer.from('window.dvTestScript=true;'),
    }}));
    const [script] = await data<Asset[]>(api.get('/api/dynamicScript/list', {headers}));
    const projectJson = JSON.stringify({layerManager: {elemConfigs: {
        video: {base: {type: 'BaseVideo'}, style: {src: video.url}},
        model: {base: {type: 'ThreeModel'}, style: {source: {url: model.url}}},
        label: {base: {type: 'BaseText'}, style: {fontFamily: font.name}},
        custom: {base: {type: 'TestComponent'}},
    }}});
    const id = await data<string>(api.post('/api/project/create', {headers, data: {name: username, dataJson: projectJson}}));
    const cover = await data<string>(upload('project/cover', {id, file: image}));
    const paths = [cover, font.url, video.url, model.url, component.url, script.url].map(path => '/' + path.replace(/^\/+/, ''));
    for (const path of paths) expect(path).toMatch(/^\/static\/[^/]+\/\d{4}\/\d{2}\/\d{2}\/.+/);
    const visitor = await browser.newPage({baseURL: url});
    try {
        for (const path of paths) {
            expect((await api.get(path)).status(), path).toBe(200);
            expect((await visitor.request.get(path)).status(), path).toBe(401);
        }
        const foreign = await account(visitor);
        for (const path of paths) expect((await visitor.request.get(path)).status(), path).toBe(404);
        await reject(visitor.request.post('/api/project/create', {headers: foreign.headers,
            data: {name: 'Invalid', dataJson: projectJson}}));
    } finally { await visitor.close(); }
    const key = component.url.split('/components/').pop()!;
    const dependencies = [{id, name: username, projectJson, fonts: [font.name], components: [key], componentBindings: {TestComponent: key}}];
    const mediaExport = await api.post('/api/export/exportProject', {headers, data: {
        ...dependencies[0], models: [model.url.split('/models/').pop()], videos: [video.url.split('/videos/').pop()],
    }});
    const mediaBytes = await mediaExport.body();
    const files = unzipSync(new Uint8Array(mediaBytes));
    const assets = JSON.parse(strFromU8(files['manifest.json'])).assets;
    expect(assets.models).toHaveLength(1);
    expect(assets.models[0].entry).toBe('world.gltf');
    expect(assets.models[0].files.map((item: {path: string}) => item.path).sort()).toEqual(['textures/tex.png', 'world.gltf']);
    expect(assets.components).toHaveLength(1);
    const componentFiles = unzipSync(files[assets.components[0].blob]);
    expect(strFromU8(componentFiles['index.js'])).toBe('window.dvTestComponent=true;');
    expect(strFromU8(componentFiles['chunks/other.js'])).toBe('window.dvTestChunk=true;');
    expect(strFromU8(files[assets.dynamicScripts[0].blob])).toBe('window.dvTestScript=true;');
    expect(Buffer.from(files[assets.videos[0].blob])).toEqual(videoFile.buffer);
    const publish = (target?: object) => data<string>(api.post('/api/release/release', {headers, data: {
        projectId: id, dependencies, releaseType: target ? 'OVERWRITE' : 'INCREMENT', ...target, encrypt: false,
    }}));
    const first = await publish();
    const second = await publish();
    const read = async (id: string) => JSON.parse((await data<{dataJson:string}>(api.post('/api/release/getReleaseData', {data: {id}}))).dataJson);
    const bundle = await read(first);
    const original = bundle.fonts[0].value;
    const config = JSON.parse(bundle.projectJson).layerManager.elemConfigs;
    const src = config.video.style.src;
    const modelUrl = config.model.style.source.url;
    const componentUrl = bundle.components[0].value;
    const scriptUrl = bundle.dynamicScripts[0].value;
    for (const path of [src, modelUrl, componentUrl, original, scriptUrl]) expect(path).toContain('/api/release/assets/' + first + '/');
    const partial = await api.get(src, {headers: {Range: 'bytes=4-19'}});
    expect(partial.status()).toBe(206);
    expect(await partial.body()).toEqual(videoFile.buffer.subarray(4, 20));
    expect((await api.get(src, {headers: {Range: 'bytes=999999999-'}})).status()).toBe(416);
    expect(await (await api.get(modelUrl.replace('world.gltf', 'textures/tex.png'))).body()).toEqual(image.buffer);
    for (const path of ['index.js.map', 'notes.md', 'unknown.js'])
        expect((await api.get(componentUrl.replace('index.js', path))).status()).toBe(404);
    await page.goto('/login');
    for (const path of [scriptUrl, componentUrl, componentUrl.replace('index.js', 'chunks/other.js')]) {
        await page.addScriptTag({url: new URL(path, url).href});
    }
    expect(await page.evaluate(() => ['dvTestScript', 'dvTestComponent', 'dvTestChunk'].every(k => Reflect.get(window, k)))).toBe(true);
    expect(await page.evaluate(async ({original, src}) => {
        const face = await new FontFace('test', 'url(' + original + ')').load();
        const video = document.createElement('video');
        video.src = src;
        await new Promise<void>((resolve, reject) => {
            video.onloadedmetadata = () => { video.currentTime = 1; };
            video.onseeked = () => resolve();
            video.onerror = () => reject(new Error('video load failed'));
        });
        return [face.status, video.videoWidth, video.currentTime];
    }, {original, src})).toEqual(['loaded', 160, 1]);
    await data(upload('font/upload', {fontFile, id: font.id}));
    const [replacement] = await data<Asset[]>(api.get('/api/font/list', {headers}));
    expect(replacement.url).toMatch(/\/\d{4}\/\d{2}\/\d{2}\/[^/]+\.ttf$/);
    expect(replacement.url).not.toBe(font.url);
    expect((await api.get(font.url)).status()).toBe(404);
    expect((await api.get(original)).status()).toBe(200);
    const target = await data<object>(api.get('/api/release/target/' + id, {headers}));
    expect(await publish(target)).toBe(second);
    const updated = (await read(second)).fonts[0].value;
    expect(updated.split('/').at(-1)).not.toBe(original.split('/').at(-1));
    await data(api.post('/api/font/batchDel', {headers, data: [font.id]}));
    for (const path of [updated, original]) expect((await api.get(path)).status()).toBe(200);

    const copy = await data<string>(api.post('/api/project/create', {headers, data: {name: 'copy', dataJson: projectJson}}));
    await data(api.post('/api/import/importProject', {headers, multipart: {
        projectId: copy, file: {name: 'media.zip', mimeType: 'application/zip', buffer: mediaBytes},
    }}));
    const imported = await data<{dataJson: string}>(api.get('/api/project/getProjectData/' + copy, {headers}));
    const copied = JSON.parse(imported.dataJson).layerManager.elemConfigs;
    const copiedModel = copied.model.style.source.url;
    expect(copiedModel).toMatch(/\/models\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/world\.gltf$/);
    expect(copiedModel).not.toBe(model.url);
    expect(await (await api.get(copiedModel.replace('world.gltf', 'textures/tex.png'))).body()).toEqual(image.buffer);
    expect(copied.video.style.src).not.toBe(video.url);
    expect(await (await api.get(copied.video.style.src)).body()).toEqual(videoFile.buffer);
    const components = await data<Asset[]>(api.get('/api/remote/component/list', {headers}));
    const copiedComponent = components.find(item => item.id !== component.id)!;
    expect(copiedComponent.url).toMatch(/\/components\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/index\.js$/);
    expect(await (await api.get(copiedComponent.url.replace('index.js', 'chunks/other.js'))).text()).toContain('dvTestChunk');
});

test('管理入口按业务授权，模板和导出的旧图片不依赖已删除的资源库记录', async ({page, browser}) => {
    test.skip(mode !== 'all' && mode !== 'management');
    const {username, id, file, open} = await createRelease(page);
    const headers = await signIn(page, username);
    const api = page.request;
    const screen = canvas(file);
    const projectJson = JSON.stringify({...screen, canvasManager: {...screen.canvasManager, assetDependencies: {badge: file}}});
    const template = await data<number>(api.post('/api/template/create', {headers, multipart: {
        name: username, templateJson: projectJson, coverFile: image,
    }}));
    const templateInfo = await data<{coverUrl:string}>(api.get('/api/template/getTemplate/' + template, {headers}));
    expect(templateInfo.coverUrl).toMatch(/\/\d{4}\/\d{2}\/\d{2}\/[^/]+\.png$/);
    const user = await data<{id:string}[]>(api.get('/api/image/getUserUploadedImageList', {headers}));
    await data(api.get('/api/image/del/' + user[0].id, {headers}));
    const admin = await browser.newPage({baseURL: url});
    try {
        const auth = await signIn(admin, 'admin');
        const info = await data<{dataJson:string}>(admin.request.get('/api/project/getProjectData/' + id, {headers: auth}));
        const managed = JSON.parse(info.dataJson).layerManager.elemConfigs.img.style.localUrl;
        expect(managed).toContain('/static/managed/PROJECT/' + id + '/');
        expect((await admin.request.get(file)).status()).toBe(404);
        expect((await admin.request.get(managed)).status()).toBe(200);
        expect((await admin.request.get(managed.replace('/' + id + '/', '/0/'))).status()).toBe(404);
        const meta = await data<{coverUrl:string}>(admin.request.get('/api/template/getTemplate/' + template, {headers: auth}));
        expect((await admin.request.get(meta.coverUrl)).status()).toBe(200);
        const foreign = await account(admin);
        expect((await admin.request.get(managed)).status()).toBe(404);
        expect((await admin.request.get(meta.coverUrl)).status()).toBe(404);
        await reject(admin.request.post('/api/project/create', {headers: foreign.headers, data: {name: 'other', dataJson: info.dataJson}}));
    } finally { await admin.close(); }
    const source = await data<{templateJson:string}>(api.get('/api/template/getTemplate/' + template, {headers}));
    const target = await data<string>(api.post('/api/project/create', {headers, data: {name: 'reused', dataJson: source.templateJson}}));
    await data(api.post('/api/template/batchDel', {headers, data: [template]}));
    const stored = await data<{dataJson:string}>(api.get('/api/project/getProjectData/' + target, {headers}));
    expect(stored.dataJson).toContain(file);
    expect(stored.dataJson).not.toContain('managed/');
    const exported = await api.post('/api/export/exportProject', {headers, data: {
        name: 'old', id, projectJson, images: [imageKey(file)],
    }});
    const bytes = await exported.body();
    const files = unzipSync(new Uint8Array(bytes));
    const manifest = JSON.parse(strFromU8(files['manifest.json']));
    expect(manifest.assets.images).toHaveLength(1);
    expect(Buffer.from(files[manifest.assets.images[0].blob])).toEqual(image.buffer);
    for (const [name, item] of Object.entries(files)) if (name.endsWith('.json')) {
        expect(strFromU8(item)).not.toMatch(/dv_assets|dv_release_|\/api\/release\/assets\/|\/static\/managed\//);
    }
    expect(await data(api.post('/api/import/importProject', {headers, multipart: {
        projectId: target, file: {name: 'project.zip', mimeType: 'application/zip', buffer: bytes},
    }}))).toBe(true);
    const imported = await data<{dataJson:string}>(api.get('/api/project/getProjectData/' + target, {headers}));
    const importedJson = JSON.parse(imported.dataJson);
    const badge = importedJson.canvasManager.assetDependencies.badge;
    expect(badge).toBe(importedJson.layerManager.elemConfigs.img.style.localUrl);
    expect(badge).not.toBe(file);
    expect((await api.get(badge)).status()).toBe(200);
    expect((await api.get(await released(page, open))).status()).toBe(200);
});

test('退出、换账号和删除账号不会使旧凭证越权，管理员可以保留或停用发布', async ({page}) => {
    test.skip(mode !== 'all' && mode !== 'management');
    for (const disable of [false, true]) {
        const {file, open, username} = await createRelease(page);
        const headers = await signIn(page, username);
        const api = page.request;
        const published = await released(page, open);
        const cookie = (await page.context().cookies()).find(c => c.name === 'dv_assets')!;
        expect(cookie.path).toBe('/static/');
        expect(cookie.httpOnly).toBe(true);
        await data(api.post('/api/authenticate/logout', {headers}));
        await page.context().addCookies([cookie]);
        expect((await api.get(file)).status()).toBe(401);
        await signIn(page, username);
        const latest = (await page.context().cookies()).find(c => c.name === 'dv_assets')!;
        const admin = await signIn(page, 'admin');
        expect((await api.get(file)).status()).toBe(404);
        const accounts = await data<{records: {id:string}[]}>(api.post('/api/user/pageList', {
            headers: admin, data: {current: 1, size: 10, searchValue: username},
        }));
        const ids = [accounts.records[0].id];
        const impact = await data<{id:string}[]>(api.post('/api/user/releaseImpact', {headers: admin, data: ids}));
        expect(impact.some(item => item.id === open)).toBe(true);
        expect(await data(api.post('/api/user/batchDel?disableReleases=' + disable, {headers: admin, data: ids}))).toBe(true);
        await page.context().addCookies([latest]);
        expect((await api.get(file)).status()).toBe(401);
        expect((await api.get(published)).status()).toBe(disable ? 404 : 200);
    }
});

test('工作台恢复登录、编辑和预览等待文件凭证，发布刷新不依赖管理账号', async ({page}) => {
    test.skip(mode !== 'all' && mode !== 'management');
    const {id, username, open} = await createRelease(page);
    await login(page, {username, password: password!});
    for (const path of ['/home/console', '/designer?id=' + id, '/preview?id=' + id]) {
        await page.context().clearCookies({name: 'dv_assets'});
        const ready = page.waitForResponse(response => new URL(response.url()).pathname === '/api/assets/session');
        await page.goto(path);
        expect((await ready).ok()).toBe(true);
        if (path.includes('?id=')) {
            const img = page.locator('img[src*="/static/images/"]').first();
            await expect(img).toBeVisible({timeout: 15000});
            await expect.poll(() => img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(1);
        }
    }
    await page.context().clearCookies();
    const requests: string[] = [];
    page.on('request', req => requests.push(new URL(req.url()).pathname));
    await page.goto('/release/' + Buffer.from(open).toString('base64'));
    await expect(page.locator('.datavisool-project-release img').first()).toBeVisible();
    expect(requests).not.toContain('/api/assets/session');
});

test('HTTPS 代理将管理域旧链接转到展示域，展示域拒绝私有地址和管理 API', async ({browser}) => {
    test.skip(mode !== 'proxy');
    const original = JSON.parse(readFileSync(fixture, 'utf8'));
    const admin = 'https://127.0.0.1:18401';
    const display = 'https://localhost:18402';
    const page = await browser.newPage({baseURL: admin, ignoreHTTPSErrors: true, locale: 'zh-CN'});
    try {
        await signIn(page, original.username);
        expect((await page.request.get(admin + original.file)).status()).toBe(200);
        expect((await page.request.get(display + original.file)).status()).toBe(404);
        expect((await page.request.post(display + '/api/assets/session')).status()).toBe(404);
        expect((await page.request.post(display + '/api/release/pageList')).status()).toBe(404);
        expect((await page.request.get(display + '/static/logo/logo.png')).status()).toBe(200);
        for (const id of [original.open, original.locked]) {
            const path = '/release/' + Buffer.from(id).toString('base64');
            await page.goto(admin + path);
            await expect(page).toHaveURL(display + path);
            if (id === original.locked) {
                await page.locator('input[type=password]').fill('asset-access', {timeout: 10000});
                await page.getByRole('button', {name: '确认'}).click({timeout: 5000});
            }
            const img = page.locator('.datavisool-project-release img').first();
            await expect(img).toBeVisible({timeout: 15000});
            expect(await img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(1);
            const resource = (await img.getAttribute('src'))!;
            expect((await page.request.get(new URL(resource, display).href)).headers()['cache-control']).toContain('no-store');
        }
        // Simulate an embedding site that allows frames. The default server keeps
        // X-Frame-Options DENY. Remove it for this one intercepted test navigation only.
        const protectedUrl = display + '/release/' + Buffer.from(original.locked).toString('base64');
        await page.route(admin + '/embed-test', route => route.fulfill({
            contentType: 'text/html', body: '<iframe src="' + protectedUrl + '"></iframe>',
        }));
        await page.route(protectedUrl, async route => {
            const response = await route.fetch();
            const headers = response.headers();
            expect(headers['x-frame-options']).toBe('DENY');
            delete headers['x-frame-options'];
            await route.fulfill({response, headers});
        });
        await page.goto(admin + '/embed-test');
        const fallback = page.frameLocator('iframe').getByRole('link', {name: '在新窗口打开'});
        await expect(fallback).toHaveAttribute('href', protectedUrl, {timeout: 12000});
        await expect(fallback).toHaveAttribute('target', '_blank');
        const cookies = await page.context().cookies();
        expect(cookies.find(c => c.name === 'dv_assets')).toMatchObject({domain: '127.0.0.1', secure: true, httpOnly: true});
        expect(cookies.find(c => c.name === 'dv_release_' + original.locked))
            .toMatchObject({domain: 'localhost', secure: true, httpOnly: true, path: '/api/release/'});
    } finally { await page.close(); }
});

test('动态脚本只能使用画布明确声明并由服务端核准的本地素材', async ({page}) => {
    test.skip(mode !== 'all' && mode !== 'lifecycle');
    const {username, id, file} = await createRelease(page);
    const headers = await signIn(page, username);
    const api = page.request;
    const badge = await data<string>(api.post('/api/image/upload', {headers, multipart: {file: image}}));
    const addScript = (name: string, source: string) => data(api.post('/api/dynamicScript/saveOrUpdate', {headers, multipart: {
        type: 'LOCAL', name, scriptFile: {name: name + '.js', mimeType: 'text/javascript', buffer: Buffer.from(source)},
    }}));
    await addScript('declared', 'window.declared=JSON.parse(document.currentScript.dataset.datavisoolAssets).badge;');
    const screen = canvas(file);
    const projectJson = JSON.stringify({...screen, canvasManager: {...screen.canvasManager, assetDependencies: {badge}}});
    const publish = () => api.post('/api/release/release', {headers, data: {
        projectId: id, releaseType: 'INCREMENT', encrypt: false, dependencies: [{id, name: username, projectJson}],
    }});
    const release = await data<string>(publish());
    await page.goto('/release/' + Buffer.from(release).toString('base64'));
    const current = () => page.evaluate(() => (window as Window & {declared?: string}).declared);
    await expect.poll(current, {timeout: 15000}).toContain('/api/release/assets/' + release + '/');
    const path = (await current())!;
    expect(path).toContain(badge.split('/').pop());
    expect(await (await api.get(path)).body()).toEqual(image.buffer);
    await addScript('hardcoded', "fetch('/static/images/badge.png');");
    await reject(publish());
    expect((await api.get(path)).status()).toBe(200);
});

