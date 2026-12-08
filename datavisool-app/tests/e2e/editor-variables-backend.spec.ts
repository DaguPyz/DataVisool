/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {test,expect,type Locator,type Page} from '@playwright/test';
import {encryptApiPayload} from './fixtures/encrypted-api-payload';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {setup,editor,login,open,shot,save} from './editor-dock/support';
setup();const panel=(p:Page)=>p.locator('.global-variable');const row=(p:Page,key:string)=>panel(p).locator('.gv-item').filter({has:p.locator('.gv-key',{hasText:key})});
async function variable(p:Page,key:string){return p.evaluate(k=>Object.values((window as any).DATAVISOOL_ENV.currentManager.globalVariableManager.getData().globalVariables).find((x:any)=>x.key===k),key);}
async function form(p:Page){const d=p.getByRole('dialog').last();await expect(d.locator('.global-variable-edit-panel')).toBeVisible();return d;}
async function setValue(p:Page,value:string){const cm=p.locator('.global-variable-edit-panel .CodeMirror').first();await cm.click();await p.keyboard.press('Meta+a');await p.keyboard.insertText(value);}
async function create(p:Page,name:string,value='123'){await panel(p).getByRole('button',{name:'新建全局变量'}).click();const d=await form(p);await d.locator('.global-variable-edit-panel input').first().fill(name);await setValue(p,value);await d.getByRole('button',{name:'保存',exact:true}).click();await expect(row(p,name)).toBeVisible();}
for(const width of [1440,1024,700,390,320])test(`全局变量面板布局 ${width}px`,async({page})=>{await page.setViewportSize({width,height:900});await editor(page);await open(page,'全局变量');await expect(panel(page).getByText('暂无全局变量')).toBeVisible();await shot(page,'编辑器全局变量',`全局变量-${width}`);const b=(await panel(page).boundingBox())!;expect(b.x+b.width).toBeLessThanOrEqual(width+1);await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);const box=(await d.boundingBox())!;expect.soft(box.x).toBeGreaterThanOrEqual(0);expect.soft(box.x+box.width).toBeLessThanOrEqual(width+1);});
test('新建静态变量、复制、去重、删除与真实保存',async({page})=>{await editor(page);await open(page,'全局变量');const name=`test_${Date.now()}`;await create(page,name);const original=row(page,name).filter({has:page.locator('.gv-key[title="'+name+'"]')});await expect(original).toBeVisible();await original.getByRole('button',{name:'复制'}).click();await expect(panel(page).locator('.gv-key[title="'+name+'-副本"]')).toBeVisible();await original.getByRole('button',{name:'复制'}).click();await expect(page.getByText('全局变量名重复')).toBeVisible();await save(page);await page.reload();await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:60000});await open(page,'全局变量');await expect(panel(page).locator('.gv-key[title="'+name+'"]')).toBeVisible();await expect(panel(page).locator('.gv-key[title="'+name+'-副本"]')).toBeVisible();expect(await variable(page,name)).toMatchObject({value:123,triggerSource:{sourceType:'static'}});expect(await variable(page,name+'-副本')).toMatchObject({value:123});const copy=panel(page).locator('.gv-item').filter({has:page.locator('.gv-key[title="'+name+'-副本"]')});await copy.getByRole('button',{name:'删除'}).click();let d=page.getByRole('dialog').last();await d.getByRole('button',{name:'否'}).click();await expect(copy).toBeVisible();await copy.getByRole('button',{name:'删除'}).click();d=page.getByRole('dialog').last();await d.getByRole('button',{name:'是'}).click();await expect(copy).toHaveCount(0);});
test('仅更改变量名应能保存',async({page})=>{await editor(page);await open(page,'全局变量');const name=`old_${Date.now()}`,changed=`new_${Date.now()}`;await create(page,name);await row(page,name).getByRole('button',{name:'编辑'}).click();const d=await form(page);await d.locator('.global-variable-edit-panel input').first().fill(changed);await d.getByRole('button',{name:'保存',exact:true}).click();await expect(row(page,changed)).toBeVisible({timeout:3500});await save(page);await page.reload();await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:60000});await open(page,'全局变量');await expect(row(page,changed)).toBeVisible();expect(await variable(page,changed)).toMatchObject({value:123,triggerSource:{sourceType:'static'}});});
test('缺失变量名时提示并保留编辑',async({page})=>{await editor(page);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);await setValue(page,'123');await d.getByRole('button',{name:'保存',exact:true}).click();await expect(page.getByText('请填写变量名')).toBeVisible();await expect(d).toBeVisible();});
test('全局变量支持各数据源选项并可取消',async({page})=>{await editor(page);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);const select=d.getByRole('combobox').first();for(const name of ['接口(API)','公共API','数据库','WebSocket','mqtt','静态数据']){await select.click();await page.getByRole('option',{name,exact:true}).click();await expect(select).toContainText(name);}await d.getByRole('button',{name:'关闭',exact:true}).click();await expect(panel(page).getByText('暂无全局变量')).toBeVisible();});
test('纯空格变量名不应保存',async({page})=>{await editor(page);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);await d.locator('.global-variable-edit-panel input').first().fill('   ');await setValue(page,'123');await d.getByRole('button',{name:'保存',exact:true}).click();await expect(d).toBeVisible({timeout:3500});await expect(panel(page).locator('.gv-item')).toHaveCount(0);});
test('320 像素变量编辑窗口控件完整可见',async({page})=>{await page.setViewportSize({width:320,height:900});await editor(page);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);await shot(page,'编辑器全局变量','全局变量-320-编辑');const input=d.locator('.global-variable-edit-panel input').first();const b=(await input.boundingBox())!;expect.soft(b.x).toBeGreaterThanOrEqual(0);expect.soft(b.x+b.width).toBeLessThanOrEqual(321);expect.soft(await d.locator('.datavisool-dialog-body').evaluate(e=>e.scrollWidth)).toBeLessThanOrEqual(await d.locator('.datavisool-dialog-body').evaluate(e=>e.clientWidth)+1);});
test('320 像素编辑窗口完整显示标题',async({page})=>{await page.setViewportSize({width:320,height:900});await editor(page);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);const title=d.locator('.datavisool-dialog-title');expect(await title.evaluate(e=>e.scrollWidth)).toBeLessThanOrEqual(await title.evaluate(e=>e.clientWidth)+1);});
test('外部数据源缺少必要配置时阻止测试',async({page})=>{await editor(page);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);const select=d.getByRole('combobox').first();for(const [source,message] of [['接口(API)','接口地址不能为空'],['公共API','请先选择一个公共API'],['数据库','请选择数据库'],['WebSocket','WebSocket链接地址不能为空'],['mqtt','MQTT服务器地址不能为空']]){await select.click();await page.getByRole('option',{name:source,exact:true}).click();await d.getByRole('button',{name:source==='数据库'?'测试SQL':'测试',exact:true}).click();await expect(page.getByText(message,{exact:true})).toBeVisible();}});

async function httpSource(payload: Record<string, number>) {
    const server = createServer((_request, response) => {
        response.writeHead(200, {'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'});
        response.end(JSON.stringify(payload));
    });
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('测试接口未启动');
    return {
        url: 'http://127.0.0.1:' + address.port + '/value',
        close() {
            server.closeAllConnections();
            return new Promise<void>(resolve => server.close(() => resolve()));
        },
    };
}

async function checkHttpResponse(dialog: Locator, url: string, resultTitle: string, payload: Record<string, number>) {
    const sent = dialog.page().waitForResponse(response => response.url() === url && response.request().method() === 'GET');
    await dialog.getByRole('button', {name: '测试', exact: true}).click();
    const response = await sent;
    expect(response.ok()).toBe(true);
    expect(await response.json()).toEqual(payload);
    const result = dialog.getByRole('region', {name: resultTitle});
    await expect(result, '试请求成功后立即显示响应结果').toContainText(Object.keys(payload)[0]);
}

async function saveHttpVariable(page: Page, dialog: Locator, name: string) {
    await dialog.getByRole('button', {name: '保存', exact: true}).click();
    await expect(row(page, name)).toBeVisible();
    await save(page);
    await page.reload();
    await expect(page.locator('#designer-ds-content')).toBeVisible({timeout: 60_000});
    await open(page, '全局变量');
    await expect(row(page, name)).toBeVisible();
    return variable(page, name);
}

test('接口数据源使用本地测试服务并保存项目', async ({page}) => {
    const payload = {dock_api_value: 73};
    const source = await httpSource(payload);
    try {
        await editor(page);
        await open(page, '全局变量');
        await panel(page).getByRole('button', {name: '新建全局变量'}).click();
        const dialog = await form(page);
        const name = 'api_' + randomUUID();
        await dialog.locator('.global-variable-edit-panel input').first().fill(name);
        await dialog.getByRole('combobox').first().click();
        await page.getByRole('option', {name: '接口(API)', exact: true}).click();
        await dialog.locator('.datavisool-field').filter({has: page.getByText('接口地址', {exact: true})}).last()
            .locator('input').fill(source.url);

        await checkHttpResponse(dialog, source.url, '响应结果', payload);
        expect(await saveHttpVariable(page, dialog, name)).toMatchObject({
            triggerSource: {sourceType: 'api', apiData: {url: source.url}},
        });
    } finally {
        await source.close();
    }
});
test('WebSocket 数据源连接本地服务并保存项目',async({page})=>{const {createServer}=await import('node:http');const {createHash}=await import('node:crypto');let connected=0;const sockets=new Set<import('node:stream').Duplex>();const server=createServer();server.on('upgrade',(req,socket)=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));connected++;const key=req.headers['sec-websocket-key'];const accept=createHash('sha1').update(String(key)+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);const msg=Buffer.from('{"dock_ws_value":82}');socket.write(Buffer.concat([Buffer.from([0x81,msg.length]),msg]));socket.on('error',()=>{});});await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const addr=server.address();if(!addr||typeof addr==='string')throw new Error('测试服务未启动');try{await editor(page);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);const name=`ws_${Date.now()}`;await d.locator('.global-variable-edit-panel input').first().fill(name);await d.getByRole('combobox').first().click();await page.getByRole('option',{name:'WebSocket',exact:true}).click();await d.locator('.datavisool-field').filter({has:page.getByText('WS地址',{exact:true})}).last().locator('input').fill(`ws://127.0.0.1:${addr.port}`);await d.getByRole('button',{name:'测试',exact:true}).click();await expect.poll(()=>connected).toBeGreaterThan(0);await expect(d.locator('.global-variable-edit-panel')).toContainText('dock_ws_value');await d.getByRole('button',{name:'保存',exact:true}).click();await expect(row(page,name)).toBeVisible();await save(page);await page.reload();await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:60000});await open(page,'全局变量');await expect(row(page,name)).toBeVisible();expect(await variable(page,name)).toMatchObject({triggerSource:{sourceType:'webSocket'}});}finally{for(const socket of sockets)socket.destroy();server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}});
test('数据库数据源查询隔离 MySQL 并保存项目',async({page})=>{const pwd=process.env.DATAVISOOL_TEST_MYSQL_PASSWORD||'',port=process.env.DATAVISOOL_TEST_MYSQL_PORT||'',db=process.env.DATAVISOOL_TEST_MYSQL_DATABASE||'';test.skip(!pwd||!/^\d+$/.test(port),'需要指定隔离测试库密码和端口');const {login}=await import('./editor-dock/support');const headers=await login(page);const source={name:`dock数据库${Date.now()}`,type:'MySQL',ip:'127.0.0.1',port,username:process.env.DATAVISOOL_TEST_MYSQL_USER||'root',password:pwd,databaseName:db,allowSqlScript:false};const encrypted=await encryptApiPayload(page, source);const added=await page.request.post('/api/commonDatabase/add',{headers,data:encrypted});expect((await added.json()).code).toBe(200);await editor(page,headers);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);const name=`db_${Date.now()}`;await d.locator('.global-variable-edit-panel input').first().fill(name);await d.getByRole('combobox').first().click();await page.getByRole('option',{name:'数据库',exact:true}).click();await d.getByRole('combobox').nth(1).click();await page.getByRole('option',{name:source.name,exact:true}).click();await setValue(page,'SELECT 73 AS dock_db_value');const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/db/executor/execute');await d.getByRole('button',{name:'测试SQL',exact:true}).click();expect((await(await response).json()).code).toBe(200);await expect(d.locator('.global-variable-edit-panel')).toContainText('dock_db_value');await d.getByRole('button',{name:'保存',exact:true}).click();await expect(row(page,name)).toBeVisible();await save(page);await page.reload();await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:60000});await open(page,'全局变量');await expect(row(page,name)).toBeVisible();expect(await variable(page,name)).toMatchObject({triggerSource:{sourceType:'database'}});});

test('公共 API 数据源通过本地服务测试并保存项目', async ({page}) => {
    const payload = {dock_common_value: 91};
    const headers = await login(page);
    const source = await httpSource(payload);
    const apiName = 'dockapi-' + randomUUID();
    let apiId: string | undefined;
    try {
        const created = await page.request.post('/api/commonApi/create', {
            headers, data: {name: apiName, url: source.url, method: 'GET'},
        });
        expect(await created.json()).toMatchObject({code: 200, data: 1});

        await editor(page, headers);
        await open(page, '全局变量');
        await panel(page).getByRole('button', {name: '新建全局变量'}).click();
        const dialog = await form(page);
        const name = 'common_' + randomUUID();
        await dialog.locator('.global-variable-edit-panel input').first().fill(name);
        await dialog.getByRole('combobox').first().click();
        await page.getByRole('option', {name: '公共API', exact: true}).click();
        await dialog.getByRole('combobox').nth(1).click();
        const searched = page.waitForResponse(response => {
            const url = new URL(response.url());
            return url.pathname === '/api/commonApi/quickSearch' && url.searchParams.get('search') === apiName;
        });
        await page.locator('.datavisool-select-search').fill(apiName);
        const found = await (await searched).json();
        expect(found).toMatchObject({code: 200, data: [{name: apiName}]});
        apiId = String(found.data[0].id);
        expect(apiId).toMatch(/^\d+$/);
        await page.getByRole('option', {name: apiName, exact: true}).click();

        await checkHttpResponse(dialog, source.url, '测试结果', payload);
        expect(await saveHttpVariable(page, dialog, name)).toMatchObject({
            triggerSource: {sourceType: 'commonApi', commonApi: {commonApiId: apiId}},
        });
    } finally {
        await source.close();
        if (apiId) {
            const removed = await page.request.post('/api/commonApi/batchDel', {headers, data: [apiId]});
            expect(await removed.json()).toMatchObject({code: 200, data: true});
        }
    }
});
test('MQTT 数据源连接本地模拟服务并保存项目',async({page})=>{const {createServer}=await import('node:http');const {createHash}=await import('node:crypto');const sockets=new Set<import('node:stream').Duplex>();let subscriptions=0;const server=createServer();server.on('upgrade',(req,socket)=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});const accept=createHash('sha1').update(String(req.headers['sec-websocket-key'])+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');const protocol=req.headers['sec-websocket-protocol']?'Sec-WebSocket-Protocol: mqtt\r\n':'';socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n${protocol}\r\n`);let pending=Buffer.alloc(0);const send=(bytes:Buffer)=>socket.write(Buffer.concat([Buffer.from([0x82,bytes.length]),bytes]));socket.on('data',chunk=>{pending=Buffer.concat([pending,Buffer.from(chunk)]);while(pending.length>=2){let len=pending[1]&127,offset=2;if(len===126){if(pending.length<4)return;len=pending.readUInt16BE(2);offset=4;}if(len===127)return;const masked=(pending[1]&128)!==0,header=offset+(masked?4:0);if(pending.length<header+len)return;const mask=masked?pending.subarray(offset,header):null;const data=Buffer.from(pending.subarray(header,header+len));if(mask)for(let i=0;i<data.length;i++)data[i]^=mask[i%4];pending=pending.subarray(header+len);if((data[0]&0xf0)===0x10)send(Buffer.from([0x20,0x02,0x00,0x00]));else if((data[0]&0xf0)===0x80){subscriptions++;let i=1;while(data[i++]&0x80){}const hi=data[i],lo=data[i+1];send(Buffer.from([0x90,0x03,hi,lo,0x00]));const topic=Buffer.from('dock/test'),message=Buffer.from('{"dock_mqtt_value":96}');const mqtt=Buffer.concat([Buffer.from([0x30,2+topic.length+message.length,0,topic.length]),topic,message]);setTimeout(()=>send(mqtt),30);}else if((data[0]&0xf0)===0xc0)send(Buffer.from([0xd0,0x00]));}});});await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const addr=server.address();if(!addr||typeof addr==='string')throw new Error('MQTT 测试服务未启动');try{await editor(page);await open(page,'全局变量');await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);const name=`mqtt_${Date.now()}`;await d.locator('.global-variable-edit-panel input').first().fill(name);await d.getByRole('combobox').first().click();await page.getByRole('option',{name:'mqtt',exact:true}).click();const field=(label:string)=>d.locator('.datavisool-field').filter({has:page.getByText(label,{exact:true})}).last().locator('input');await field('地址').fill('ws://127.0.0.1');await field('端口').fill(String(addr.port));await field('主题').fill('dock/test');await d.getByRole('button',{name:'测试',exact:true}).click();await expect.poll(()=>subscriptions,{timeout:12000}).toBeGreaterThan(0);await expect(d.locator('.global-variable-edit-panel')).toContainText('dock_mqtt_value');await d.getByRole('button',{name:'保存',exact:true}).click();await expect(row(page,name)).toBeVisible();await save(page);await page.reload();await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:60000});await open(page,'全局变量');await expect(row(page,name)).toBeVisible();expect(await variable(page,name)).toMatchObject({triggerSource:{sourceType:'mqtt'}});}finally{for(const socket of sockets)socket.destroy();server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}});
test('主动渲染开关随变量保存并恢复',async({page})=>{await editor(page);await open(page,'全局变量');const name=`render_${Date.now()}`;await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);await d.locator('.global-variable-edit-panel input').first().fill(name);const toggle=d.getByRole('switch').first();await toggle.click();await expect(toggle).toHaveAttribute('aria-checked','true');await setValue(page,'123');await d.getByRole('button',{name:'保存',exact:true}).click();await expect(row(page,name)).toBeVisible();await save(page);await page.reload();await expect(page.locator('#designer-ds-content')).toBeVisible({timeout:60000});expect(await variable(page,name)).toMatchObject({reRender:true});await open(page,'全局变量');await expect(row(page,name)).toContainText('主动渲染');});
test('编辑变量时拒绝与已有变量重名',async({page})=>{await editor(page);await open(page,'全局变量');const a=`duplicate_a_${Date.now()}`,b=`duplicate_b_${Date.now()}`;await create(page,a);await create(page,b);await row(page,b).getByRole('button',{name:'编辑'}).click();const d=await form(page);await d.locator('.global-variable-edit-panel input').first().fill(a);await setValue(page,'456');await d.getByRole('button',{name:'保存',exact:true}).click();await expect(page.getByText('全局变量名重复')).toBeVisible();await expect(d).toBeVisible();});

test('变量名去除空格后进行重复校验',async({page})=>{await editor(page);await open(page,'全局变量');const name=`trim_${Date.now()}`;await create(page,name);await panel(page).getByRole('button',{name:'新建全局变量'}).click();const d=await form(page);await d.locator('.global-variable-edit-panel input').first().fill(`  ${name}  `);await setValue(page,'123');await d.getByRole('button',{name:'保存',exact:true}).click();await expect(page.getByText('全局变量名重复')).toBeVisible();await expect(d).toBeVisible();});
