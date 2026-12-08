/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {test,expect,type Locator,type Page} from '@playwright/test';
import {setup,editor,open,shot,layers,save} from './editor-dock/support';
import ProjectDataCodecUtil from '../../src/util/ProjectDataCodecUtil.ts';
setup();const panel=(p:Page)=>p.locator('.sub-project');const item=(p:Page,name:string)=>panel(p).locator('.sub-project-item').filter({hasText:name});

async function addEncodedSnapshot(page: Page, rootId: string, name: string, encoded: string) {
    const key = `DATAVISOOL_${rootId}`;
    const snapshot = {encoded, meta: {id: rootId, name}, saveTime: Date.now()};
    // Seed the persisted format directly so the legacy recovery cases also run against the packaged app.
    await page.evaluate(({key, snapshot}) => new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('AutoSaveDB');
        request.onupgradeneeded = () => { request.result.createObjectStore('autosave_store'); };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result;
            const transaction = db.transaction('autosave_store', 'readwrite');
            transaction.oncomplete = () => { db.close(); resolve(); };
            transaction.onabort = () => { db.close(); reject(transaction.error); };
            const store = transaction.objectStore('autosave_store');
            const saved = store.get(key);
            saved.onsuccess = () => {
                const list = Array.isArray(saved.result) ? saved.result : [];
                store.put([...list, snapshot], key);
            };
        };
    }), {key, snapshot});
}

function addSnapshot(page: Page, rootId: string, name: string, content: string) {
    return addEncodedSnapshot(page, rootId, name, Buffer.from(content).toString('base64'));
}

async function openSnapshots(page: Page) {
    await page.getByRole('button', {name: '更多项目操作'}).click();
    await page.getByRole('menuitem', {name: '本地自动存储恢复'}).click();
    return page.locator('.restore-local-storage-modal');
}

async function restoreSnapshot(dialog: Locator, name: RegExp) {
    const choice = dialog.getByRole('button', {name});
    await expect(choice).toBeVisible();
    await choice.click();
    await dialog.getByRole('button', {name: '恢复', exact: true}).click();
}

async function chooseSnapshot(page: Page, name: string) {
    const dialog = await openSnapshots(page);
    await restoreSnapshot(dialog, new RegExp(name));
    return dialog;
}

const readWorkspace = (page: Page) => page.evaluate(() => {
    const manager = window.DATAVISOOL_ENV.currentManager;
    return {id: manager.id, width: manager.canvasManager.canvasConfig.width};
});

test('连续选择子项目时取消旧请求，只打开最后选择的项目', async ({page}) => {
    await editor(page);
    await open(page, '子项目');
    const first = await create(page, '先选择');
    const last = await create(page, '后选择');
    const dataPath = `**/api/project/getProjectData/${first}`;
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(dataPath, async route => {
        await gate;
        await route.continue().catch(() => {});
    });
    try {
        const started = page.waitForRequest(dataPath);
        await item(page, '先选择').click();
        const request = await started;
        const aborted = page.waitForEvent('requestfailed', {predicate: candidate => candidate === request, timeout: 15_000});
        await item(page, '后选择').click();
        expect((await aborted).failure()?.errorText).toContain('ERR_ABORTED');
        await expect.poll(() => readWorkspace(page)).toMatchObject({id: last});
        await expect(item(page, '后选择')).toHaveClass(/sub-project-item-active/);
    } finally {
        release();
    }
});

test('旧格式快照按内容中的项目 ID 恢复，主子画布分别保留', async ({page}) => {
    const {id} = await editor(page);
    await open(page, '子项目');
    const childId = await create(page, '快照子项目');
    await addSnapshot(page, id, '旧子项目快照', JSON.stringify({
        id: childId,
        dataJson: ProjectDataCodecUtil.compress(JSON.stringify({canvasManager: {width: 646, height: 356}})),
    }));
    await addSnapshot(page, id, '主项目快照', JSON.stringify({
        id,
        dataJson: JSON.stringify({canvasManager: {width: 872, height: 493}}),
    }));

    const childDialog = await chooseSnapshot(page, '旧子项目快照');
    await expect(childDialog).toHaveCount(0);
    await expect.poll(() => readWorkspace(page)).toEqual({id: childId, width: 646});
    await expect(item(page, '快照子项目')).toHaveClass(/sub-project-item-active/);
    await save(page);

    const rootDialog = await chooseSnapshot(page, '主项目快照');
    await expect(rootDialog).toHaveCount(0);
    await expect.poll(() => readWorkspace(page)).toEqual({id, width: 872});
    await item(page, '快照子项目').click();
    await expect.poll(() => readWorkspace(page)).toEqual({id: childId, width: 646});
    await item(page, '主项目').click();
    await expect.poll(() => readWorkspace(page)).toEqual({id, width: 872});
});

for (const damage of ['内容', '编码'] as const) {
    test(`损坏的本地快照（${damage}）保留当前画布，并允许重新选择`, async ({page}) => {
        const {id} = await editor(page);
        await page.getByRole('button', {name: '添加基础文本'}).click();
        await expect.poll(async () => (await layers(page)).length).toBe(1);
        if (damage === '内容') {
            await addSnapshot(page, id, '损坏快照', JSON.stringify({id, dataJson: 'invalid'}));
        } else {
            await addEncodedSnapshot(page, id, '损坏快照', '***invalid base64***');
        }
        await addSnapshot(page, id, '可用快照', JSON.stringify({id, dataJson: JSON.stringify({
            canvasManager: {width: 800, height: 450},
        })}));
        const dialog = await openSnapshots(page);
        await expect(dialog.getByRole('button', {name: /可用快照/})).toBeVisible();
        await restoreSnapshot(dialog, /损坏快照/);
        await expect(dialog).toBeVisible();
        await expect(page.getByText('备份数据错误，无法恢复')).toBeVisible();
        await expect.poll(() => readWorkspace(page)).toEqual({id, width: 1920});
        await expect.poll(async () => (await layers(page)).length).toBe(1);
        await restoreSnapshot(dialog, /可用快照/);
        await expect(dialog).toHaveCount(0);
        await expect.poll(() => readWorkspace(page)).toEqual({id, width: 800});
    });
}
async function create(p:Page,name:string){await panel(p).getByRole('button',{name:'新建子项目',exact:true}).first().click();const d=p.locator('.new-project-dialog');await expect(d).toBeVisible();await d.getByPlaceholder('请输入项目名称').fill(name);const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/project/createSubProject');await d.getByRole('button',{name:'创建项目'}).click();const body=await(await response).json();expect(body.code).toBe(200);await expect(item(p,name)).toBeVisible();return String(body.data);}
for(const width of [1440,1024,700,390,320])test(`子项目布局 ${width}px`,async({page})=>{await page.setViewportSize({width,height:900});await editor(page);await open(page,'子项目');await expect(panel(page).getByText('主项目',{exact:true})).toBeVisible();await shot(page,'编辑器子项目',`子项目-${width}`);const box=(await panel(page).boundingBox())!;expect(box.x+box.width).toBeLessThanOrEqual(width+1);});
test('创建、搜索、取消及真实删除',async({page})=>{const {id,headers}=await editor(page);await open(page,'子项目');const one=`子项目甲-${Date.now()}`,two=`子项目乙-${Date.now()}`;const subId=await create(page,one);await create(page,two);const search=panel(page).getByPlaceholder('搜索项目');await search.fill(`  ${one}  `);await expect(item(page,one)).toBeVisible();await expect(item(page,two)).toHaveCount(0);await search.fill('不存在');await expect(panel(page).getByText('未找到项目')).toBeVisible();await search.fill('');await expect(item(page,two)).toBeVisible();await item(page,one).getByRole('button',{name:`删除子项目「${one}」`}).click();let d=page.getByRole('dialog').last();await d.getByRole('button',{name:'取消'}).click();await expect(item(page,one)).toBeVisible();await item(page,one).getByRole('button',{name:`删除子项目「${one}」`}).click();d=page.getByRole('dialog').last();const deleted=page.waitForResponse(r=>new URL(r.url()).pathname===`/api/project/deleteSubProject/${id}/${subId}`);await d.getByRole('button',{name:'删除',exact:true}).click();expect((await(await deleted).json()).data).toBe(true);await expect(item(page,one)).toHaveCount(0);const res=await page.request.get(`/api/project/getSubProjectList/${id}`,{headers});const data=await res.json();expect(data.data.some((x:{id:string})=>String(x.id)===subId)).toBe(false);});
test('重命名后刷新应保留新名称',async({page})=>{await editor(page);await open(page,'子项目');const name=`重命名前-${Date.now()}`,changed=`重命名后-${Date.now()}`;await create(page,name);await item(page,name).locator('.sub-project-item-content').dblclick();const input=panel(page).locator('.sub-project-edit-input input');await input.fill(changed);await input.press('Enter');await expect(item(page,changed)).toBeVisible();await page.reload();await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:60000});await open(page,'子项目');await expect(item(page,changed)).toBeVisible({timeout:4000});});
test('切换主项目与子项目保存各自画布',async({page})=>{await editor(page);await page.getByRole('button',{name:'添加基础文本'}).click();await expect.poll(async()=>(await layers(page)).length).toBe(1);await open(page,'子项目');const name=`画布切换-${Date.now()}`;const subId=await create(page,name);await item(page,name).click();await expect.poll(()=>page.evaluate(()=>(window as any).DATAVISOOL_ENV.currentManager.id)).toBe(subId);await expect.poll(async()=>(await layers(page)).length).toBe(0);await page.getByRole('button',{name:'添加基础色块'}).click();await expect.poll(async()=>(await layers(page)).some(x=>x.type==='BaseColorBlock')).toBe(true);await panel(page).locator('.main-project').click();await expect.poll(async()=>(await layers(page)).some(x=>x.type==='BaseText')).toBe(true);expect((await layers(page)).some(x=>x.type==='BaseColorBlock')).toBe(false);await item(page,name).click();await expect.poll(async()=>(await layers(page)).some(x=>x.type==='BaseColorBlock')).toBe(true);});
test('子项目条目支持键盘切换',async({page})=>{await editor(page);await open(page,'子项目');const name=`键盘-${Date.now()}`;await create(page,name);const row=item(page,name);expect(await row.evaluate(e=>(e as HTMLElement).tabIndex)).toBeGreaterThanOrEqual(0);await row.focus();await page.keyboard.press('Enter');await expect(row).toHaveClass(/sub-project-item-active/);});
test('新建取消、空名称校验及放弃重命名',async({page})=>{await editor(page);await open(page,'子项目');await panel(page).getByRole('button',{name:'新建子项目',exact:true}).first().click();let d=page.locator('.new-project-dialog');await d.getByRole('button',{name:'取消'}).click();await expect(d).toHaveCount(0);await panel(page).getByRole('button',{name:'新建子项目',exact:true}).first().click();d=page.locator('.new-project-dialog');await d.getByPlaceholder('请输入项目名称').fill('   ');await d.getByRole('button',{name:'创建项目'}).click();await expect(d).toBeVisible();await d.getByRole('button',{name:'取消'}).click();const name=`放弃重命名-${Date.now()}`;await create(page,name);await item(page,name).locator('.sub-project-item-content').dblclick();const input=panel(page).locator('.sub-project-edit-input input');await input.fill('不应保存');await input.press('Escape');await expect(item(page,name)).toBeVisible();});
test('删除当前子项目后应返回主项目',async({page})=>{const {id}=await editor(page);await open(page,'子项目');const name=`当前子项目-${Date.now()}`;const subId=await create(page,name);await item(page,name).click();await expect.poll(()=>page.evaluate(()=>(window as any).DATAVISOOL_ENV.currentManager.id)).toBe(subId);await item(page,name).getByRole('button',{name:`删除子项目「${name}」`}).click();const response=page.waitForResponse(r=>new URL(r.url()).pathname===`/api/project/deleteSubProject/${id}/${subId}`);await page.getByRole('dialog').last().getByRole('button',{name:'删除',exact:true}).click();expect((await(await response).json()).data).toBe(true);await expect.poll(()=>page.evaluate(()=>(window as any).DATAVISOOL_ENV.currentManager.id),{timeout:5000}).toBe(id);});

test('重命名当前子项目并保存画布后仍保留新名称',async({page})=>{await editor(page);await open(page,'子项目');const name=`活动重命名前-${Date.now()}`,changed=`活动重命名后-${Date.now()}`;const subId=await create(page,name);await item(page,name).click();await expect.poll(()=>page.evaluate(()=>(window as any).DATAVISOOL_ENV.currentManager.id)).toBe(subId);await item(page,name).locator('.sub-project-item-content').dblclick();const input=panel(page).locator('.sub-project-edit-input input');await input.fill(changed);await input.press('Enter');await expect(item(page,changed)).toBeVisible();await save(page);await page.reload();await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:60000});await open(page,'子项目');await expect(item(page,changed)).toBeVisible();});
test('重命名失败时保留输入并显示错误',async({page})=>{await editor(page);await open(page,'子项目');const name=`失败重命名-${Date.now()}`;await create(page,name);await item(page,name).locator('.sub-project-item-content').dblclick();const input=panel(page).locator('.sub-project-edit-input input');await input.fill('新名称');await page.route('**/api/project/update',route=>route.fulfill({json:{code:200,msg:'成功',data:false}}));await input.press('Enter');await expect(page.getByText('重命名失败')).toBeVisible();await expect(input).toHaveValue('新名称');});
