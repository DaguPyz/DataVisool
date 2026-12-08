/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test, type Page} from '@playwright/test';
import {encryptApiPayload} from './fixtures/encrypted-api-payload';
import {execFileSync} from 'node:child_process';
import {readFileSync, rmSync, existsSync} from 'node:fs';
import path from 'node:path';

const backend = process.env.DATAVISOOL_SERVER_DEV_TARGET || '';
const username = process.env.DATAVISOOL_E2E_USERNAME || '';
const password = process.env.DATAVISOOL_E2E_PASSWORD || '';
const db = process.env.DATAVISOOL_TEST_MYSQL_DATABASE || '';
const container = process.env.DATAVISOOL_TEST_MYSQL_CONTAINER || '';
const dbPassword = process.env.DATAVISOOL_TEST_MYSQL_PASSWORD || '';
const resourceRoot = process.env.DATAVISOOL_TEST_RESOURCE_ROOT || '';
const enabled = process.env.DATAVISOOL_E2E_ALLOW_WRITES === 'isolated' && username === 'admin' && password === 'UserE2e123!' && !!dbPassword
    && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(backend) && /^datavisool_setting_test_[a-z0-9_]+$/.test(db)
    && /^datavisool-setting-e2e-[a-z0-9-]+$/.test(container) && /^\/private\/tmp\/datavisool-setting-e2e-[a-z0-9-]+$/.test(resourceRoot);
test.skip(!enabled,'需要隔离设置测试库、专用容器、资源目录、本地后端及隔离写入开关');
test.use({trace:'off',screenshot:'off',video:'off'}); test.setTimeout(50_000);
const passwordHash='$2y$10$o6lrWnPKYbld.LjJjeLuue.4aENI5CUgeW3Aj5UC8IioowLXyemUa';
const newPassword='Setting-Test-Password9!';
const logoDir=path.join(resourceRoot,'static/logo');
const imageBytes=readFileSync(path.resolve('src/plugins/settings-brand/assets/datavisool-brand.png'));
function sql(query:string) {if(!enabled) throw new Error('只允许访问隔离测试库'); return execFileSync('docker',['exec','-e',`MYSQL_PWD=${dbPassword}`,container,'mysql','-uroot','--default-character-set=utf8mb4','--batch','--skip-column-names',db,'-e',query],{encoding:'utf8'}).trim();}
const nav=(p:Page)=>p.locator('[class*="navCard"]');
const body=(p:Page)=>p.locator('[class*="contentCard"]');
const field=(p:Page,label:string)=>p.locator('[class*="accountFieldCard"]').filter({has:p.locator('[class*="accountFieldLabel"]').getByText(label,{exact:true})});
async function signIn(page: Page, account = {username, password}) {
    await page.addInitScript(() => {
        if (!localStorage.getItem('datavisool-i18n-locale')) localStorage.setItem('datavisool-i18n-locale', 'zh-CN');
    });
    await page.goto('/login');
    await page.getByLabel('用户名').fill(account.username);
    await page.getByLabel('密码').fill(account.password);
    await page.getByRole('button', {name: '登录', exact: true}).click();
    await expect(page).toHaveURL(/\/home\/console$/, {timeout: 20_000});
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO') || '{}').token as string);
    expect(token).toBeTruthy();
    return {Authorization: `Bearer ${token}`};
}

async function login(page: Page) {
    const headers = await signIn(page);
    const loaded = page.waitForResponse(response => new URL(response.url()).pathname === '/api/user/getUser/1');
    await page.goto('/home/setting');
    await loaded;
    await expect(body(page).getByText('当前登录账号信息')).toBeVisible();
    return headers;
}
async function section(p:Page,label:string){await nav(p).getByText(label,{exact:true}).click();}
async function edit(p:Page,label:string){await field(p,label).getByRole('button',{name:`编辑${label}`}).click();}
async function save(p:Page,label:string,value:string){await edit(p,label); await field(p,label).locator('input').fill(value); const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/user/update'); await field(p,label).getByRole('button',{name:'保存'}).click(); return await response;}
async function watchMessages(p:Page){await p.evaluate(()=>{(window as any).__settingMessages=[]; new MutationObserver(()=>document.querySelectorAll('.datavisool-global-message-content').forEach(el=>(window as any).__settingMessages.push(el.textContent))).observe(document.body,{childList:true,subtree:true});});}
async function upload(p:Page,title:string,buffer:Buffer=imageBytes,mimeType='image/png'){const [chooser]=await Promise.all([p.waitForEvent('filechooser'),body(p).getByRole('button',{name:new RegExp(title)}).click()]); await chooser.setFiles({name:'setting-test.png',mimeType,buffer});}
test.beforeEach(()=>{sql(`DELETE FROM auth_user_role WHERE user_id<>1; DELETE FROM local_auth WHERE user_id<>1; DELETE FROM user WHERE id<>1; UPDATE user SET name='系统管理员',username='admin',phone=NULL,email=NULL WHERE id=1; UPDATE local_auth SET password='${passwordHash}',deleted=0 WHERE user_id=1; DELETE FROM web_update_skip;`); if(existsSync(logoDir)) rmSync(logoDir,{recursive:true,force:true});});

for(const width of [1440,1024,700,390]) for(const name of ['账号','通用','品牌','关于']) test(`页面布局 ${name} ${width}px`,async({page})=>{await page.setViewportSize({width,height:900}); await page.emulateMedia({reducedMotion:'reduce'}); await login(page); if(name!=='账号') await section(page,name); await expect(body(page)).toBeVisible(); if(name==='品牌') {for(const label of ['品牌主图','品牌LOGO']) {const image=body(page).getByRole('img',{name:label}); await expect.soft.poll(()=>image.evaluate((el:HTMLImageElement)=>el.complete && el.naturalWidth>0)).toBe(true); const info=await image.evaluate((el:HTMLImageElement)=>({src:el.getAttribute('src'),complete:el.complete,width:el.naturalWidth})); if(!info.width) console.log('品牌默认图未解码',label,JSON.stringify(info));}} await page.screenshot({path:test.info().outputPath(`设置-${name}-${width}.png`),animations:'disabled'}); const d=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth})); expect.soft(d.scroll).toBeLessThanOrEqual(d.width); const box=await body(page).boundingBox(); expect.soft(box!.x).toBeGreaterThanOrEqual(0); expect.soft(box!.x+box!.width).toBeLessThanOrEqual(width+1); for(const label of ['账号','通用','品牌','关于']) await expect.soft(nav(page).getByText(label,{exact:true})).toBeVisible();});

test('账号默认显示、编辑取消和 Escape 撤销',async({page})=>{await login(page); await expect(body(page)).toContainText('系统管理员'); await expect(field(page,'显示名称')).toContainText('系统管理员'); await expect(field(page,'电话')).toContainText('-'); await expect(field(page,'邮箱')).toContainText('-'); await expect(field(page,'密码')).toContainText('******'); await edit(page,'显示名称'); await field(page,'显示名称').locator('input').fill('discarded'); await field(page,'显示名称').getByRole('button',{name:'取消'}).click(); await expect(field(page,'显示名称')).toContainText('系统管理员'); await edit(page,'电话'); await field(page,'电话').locator('input').fill('12345'); await field(page,'电话').locator('input').press('Escape'); await expect(field(page,'电话')).toContainText('-'); expect(sql('SELECT CONCAT(name,\":\",IFNULL(phone,\"\")) FROM user WHERE id=1')).toBe('系统管理员:');});

test('姓名、电话、邮箱保存、清空及刷新持久化',async({page})=>{await login(page); for(const [label,value] of [['显示名称','设置测试员'],['电话','13800138000'],['邮箱','setting@example.test']]) {const r=await save(page,label,value); expect((await r.json()).data).toBe(true); await expect(field(page,label)).toContainText(value);} expect(sql('SELECT CONCAT(name,\":\",phone,\":\",email) FROM user WHERE id=1')).toBe('设置测试员:13800138000:setting@example.test'); await page.reload(); await expect(field(page,'邮箱')).toContainText('setting@example.test'); const r=await save(page,'电话',''); expect((await r.json()).data).toBe(true); await expect(field(page,'电话')).toContainText('-'); expect(sql("SELECT IF(phone IS NULL,'NULL',CONCAT('[',phone,']')) FROM user WHERE id=1")).toBe('[]');});

test('空显示名称及错误邮箱阻止保存',async({page})=>{await login(page); await edit(page,'显示名称'); await field(page,'显示名称').locator('input').fill('   '); await field(page,'显示名称').getByRole('button',{name:'保存'}).click(); await expect(page.getByText('请输入显示名称',{exact:true})).toBeVisible(); await field(page,'显示名称').getByRole('button',{name:'取消'}).click(); await edit(page,'邮箱'); await field(page,'邮箱').locator('input').fill('invalid-mail'); await field(page,'邮箱').getByRole('button',{name:'保存'}).click(); await expect(page.getByText('请输入正确的邮箱地址')).toBeVisible(); expect(sql('SELECT IFNULL(email,\"\") FROM user WHERE id=1')).toBe('');});

test('Enter 保存并同步首页用户信息',async({page})=>{await login(page); await edit(page,'显示名称'); await field(page,'显示名称').locator('input').fill('Enter名字'); const r=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/user/update'); await field(page,'显示名称').locator('input').press('Enter'); expect((await (await r).json()).data).toBe(true); await expect(field(page,'显示名称')).toContainText('Enter名字'); expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO')||'{}').name)).toBe('Enter名字'); expect(sql('SELECT name FROM user WHERE id=1')).toBe('Enter名字');});

test('显示名称与只读登录用户名明确区分',async({page})=>{await login(page); await expect(body(page)).toContainText('用户名：admin'); const r=await save(page,'显示名称','新显示名称'); expect((await r.json()).data).toBe(true); await expect(field(page,'显示名称')).toContainText('新显示名称'); await expect(body(page)).toContainText('用户名：admin'); expect(sql('SELECT CONCAT(username,":",name) FROM user WHERE id=1')).toBe('admin:新显示名称');});

test('修改密码真实生效且旧密码不可登录',async({page,browser,baseURL})=>{await login(page); const r=await save(page,'密码',newPassword); expect((await r.json()).data).toBe(true); await expect(field(page,'密码')).toContainText('******'); const context=await browser.newContext({baseURL}); await context.addInitScript(()=>localStorage.setItem('datavisool-i18n-locale','zh-CN')); const p=await context.newPage(); await p.goto('/login'); await p.getByLabel('用户名').fill(username); await p.getByLabel('密码').fill(password); let response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/authenticate/login'); await p.getByRole('button',{name:'登录',exact:true}).click(); expect((await (await response).json()).code).not.toBe(200); await p.getByLabel('密码').fill(newPassword); response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/authenticate/login'); await p.getByRole('button',{name:'登录',exact:true}).click(); expect((await (await response).json()).code).toBe(200); await expect(p).toHaveURL(/\/home\/console$/); await context.close();});

test('账号密码设置应拒绝短密码',async({page})=>{await login(page); await edit(page,'密码'); await field(page,'密码').locator('input').fill('123456'); let requests=0; page.on('request',r=>{if(new URL(r.url()).pathname==='/api/user/update') requests++;}); await field(page,'密码').getByRole('button',{name:'保存'}).click(); await page.waitForTimeout(1200); expect(requests).toBe(0); await expect(field(page,'密码').locator('input')).toBeVisible();});

test('账号更新返回 false 时保留编辑且不提示成功',async({page})=>{await login(page); await watchMessages(page); await page.route('**/api/user/update',route=>route.fulfill({json:{code:200,msg:'成功',data:false}})); await edit(page,'显示名称'); await field(page,'显示名称').locator('input').fill('not-saved'); const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/user/update'); await field(page,'显示名称').getByRole('button',{name:'保存'}).click(); await response; await page.waitForTimeout(600); expect.soft(await page.evaluate(()=>(window as any).__settingMessages)).not.toContain('修改成功'); await expect(field(page,'显示名称').locator('input')).toBeVisible(); await expect(page.getByText('修改成功')).toHaveCount(0); expect(sql('SELECT name FROM user WHERE id=1')).toBe('系统管理员');});

test('账号保存失败保留输入并可真实重试',async({page})=>{await login(page); let fail=true; await page.route('**/api/user/update',async route=>{if(fail){fail=false; await route.fulfill({json:{code:500,msg:'模拟账号保存失败',data:null}});} else await route.continue();}); await edit(page,'电话'); await field(page,'电话').locator('input').fill('13912345678'); await field(page,'电话').getByRole('button',{name:'保存'}).click(); await expect(page.getByText('模拟账号保存失败')).toBeVisible(); await expect(field(page,'电话').locator('input')).toHaveValue('13912345678'); const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/user/update'); await field(page,'电话').getByRole('button',{name:'保存'}).click(); expect((await (await response).json()).data).toBe(true); await expect(field(page,'电话')).toContainText('13912345678'); expect(sql('SELECT phone FROM user WHERE id=1')).toBe('13912345678');});

test('通用语言切换与刷新持久化',async({page})=>{await login(page); await section(page,'通用'); await expect(body(page).getByText('界面语言')).toBeVisible(); await body(page).getByRole('combobox').click(); await page.getByRole('option',{name:'English',exact:true}).click(); await expect(body(page)).toContainText('Interface language'); expect(await page.evaluate(()=>localStorage.getItem('datavisool-i18n-locale'))).toBe('en-US'); await page.reload(); await nav(page).getByText('General',{exact:true}).click(); await expect(body(page)).toContainText('Interface language'); await body(page).getByRole('combobox').click(); await page.getByRole('option',{name:'Simplified Chinese',exact:true}).click(); await expect(body(page)).toContainText('界面语言');});

for(const [title,api,file] of [['品牌主图','updateMainLogo','main-logo.png'],['品牌LOGO','updateLogo','logo.png']]) test(`${title}真实上传、预览和刷新保留`,async({page})=>{await login(page); await section(page,'品牌'); const response=page.waitForResponse(r=>new URL(r.url()).pathname===`/api/config/${api}`); await upload(page,title); expect((await (await response).json()).data).toBe(true); await expect.poll(()=>existsSync(path.join(logoDir,file))).toBe(true); expect(readFileSync(path.join(logoDir,file)).equals(imageBytes)).toBe(true); const image=body(page).getByRole('img',{name:title}); await expect(image).toHaveAttribute('src',new RegExp(`/static/logo/${file.replace('.','\\.')}`)); await expect.soft.poll(()=>image.evaluate((el:HTMLImageElement)=>el.complete && el.naturalWidth>0)).toBe(true); const res=await page.request.get(`/static/logo/${file}`); expect(res.ok()).toBe(true); expect((await res.body()).equals(imageBytes)).toBe(true); await page.reload(); await section(page,'品牌'); const after=body(page).getByRole('img',{name:title}); await expect(after).toHaveAttribute('src',new RegExp(`/static/logo/${file.replace('.','\\.')}`)); await expect.soft.poll(()=>after.evaluate((el:HTMLImageElement)=>el.complete && el.naturalWidth>0)).toBe(true);});

test('品牌非图片文件被真实后端拒绝',async({page})=>{await login(page); await section(page,'品牌'); const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateMainLogo'); await upload(page,'品牌主图',Buffer.from('not an image'),'text/plain'); const json=await (await response).json(); expect(json.code).not.toBe(200); expect(existsSync(path.join(logoDir,'main-logo.png'))).toBe(false);});

for(const [title,api] of [['品牌主图','updateMainLogo'],['品牌LOGO','updateLogo']]) test(`${title}模拟 false 应提示失败`,async({page})=>{await login(page); await section(page,'品牌'); await watchMessages(page); await page.route(`**/api/config/${api}`,route=>route.fulfill({json:{code:200,msg:'成功',data:false}})); const response=page.waitForResponse(r=>new URL(r.url()).pathname===`/api/config/${api}`); await upload(page,title); await response; await page.waitForTimeout(500); expect.soft(await page.evaluate(()=>(window as any).__settingMessages)).not.toContain('已保存'); await expect(page.getByText('保存失败',{exact:true})).toBeVisible();});

test('品牌上传后损坏图片不应被接受',async({page})=>{await login(page); await section(page,'品牌'); const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateLogo'); await upload(page,'品牌LOGO',Buffer.from('not a real image'),'image/png'); const json=await (await response).json(); expect(json.code===200 && json.data===true).toBe(false); expect(existsSync(path.join(logoDir,'logo.png'))).toBe(false);});


test('关于：报告问题打开 GitHub Issues',async({page})=>{await login(page); await section(page,'关于'); await expect(body(page).getByRole('button',{name:/联系我们/})).toHaveCount(0); await page.evaluate(()=>{(window as any).__openedUrl = null; window.open = ((url: string | URL | undefined)=>{(window as any).__openedUrl = String(url); return null;}) as typeof window.open;}); await body(page).getByRole('button',{name:/报告问题/}).click(); await expect.poll(()=>page.evaluate(()=>(window as any).__openedUrl)).toBe('https://github.com/DaguPyz/DataVisool/issues');});


test('首页菜单进入设置并切换四个子页面',async({page})=>{await login(page); await page.goto('/home/console'); await page.getByText('设置',{exact:true}).last().click(); await expect(page).toHaveURL(/\/home\/setting$/); await expect(body(page).getByText('当前登录账号信息')).toBeVisible(); for(const name of ['通用','品牌','关于','账号']) {await section(page,name); await expect(body(page).locator('[class*="sectionTitle"]')).toHaveText(name);}});

test('普通用户不能修改品牌资源',async({page,browser,baseURL})=>{const headers=await login(page); const created=await page.request.post('/api/user/create',{headers,data:{username:'setting_regular',name:'普通用户',password:newPassword}}); expect((await created.json()).code).toBe(200); const context=await browser.newContext({baseURL}); await context.addInitScript(()=>localStorage.setItem('datavisool-i18n-locale','zh-CN')); const p=await context.newPage(); await p.goto('/login'); await p.getByLabel('用户名').fill('setting_regular'); await p.getByLabel('密码').fill(newPassword); await p.getByRole('button',{name:'登录',exact:true}).click(); await expect(p).toHaveURL(/\/home\/console$/); await p.goto('/home/setting'); await section(p,'品牌'); const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateLogo'); await upload(p,'品牌LOGO'); const r=await response; const result=await r.json().catch(()=>({})); expect(r.ok() && result.code===200 && result.data===true).toBe(false); expect(existsSync(path.join(logoDir,'logo.png'))).toBe(false); await context.close();});


test('390 像素报告问题入口应完整位于视口',async({page})=>{await page.setViewportSize({width:390,height:900}); await login(page); await section(page,'关于'); const link=body(page).getByRole('button',{name:/报告问题/}); await expect(link).toBeVisible(); const box=await link.boundingBox(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x+box!.width).toBeLessThanOrEqual(391);});

for(const width of [1440,1024]) test(`账号密码卡片应占满内容宽度 ${width}px`,async({page})=>{await page.setViewportSize({width,height:900}); await login(page); const card=await field(page,'密码').boundingBox(); const parent=await field(page,'密码').locator('..').boundingBox(); expect(card!.width/parent!.width).toBeGreaterThan(0.9);});

test('真实后端拒绝直接提交弱密码并保留原密码',async({page})=>{const headers=await login(page); for(const value of ['123456','😀😀😀😀','a'.repeat(73)]) {const encoded=await encryptApiPayload(page, {id: '1', password: value}); const res=await page.request.post('/api/user/update',{headers,data:encoded}); expect((await res.json()).code).not.toBe(200);} expect(sql("SELECT password FROM local_auth WHERE user_id=1")).toBe(passwordHash);});

test('关于页不显示未经核实的发布日期和更新入口',async({page})=>{await login(page); await section(page,'关于'); await expect(body(page)).toContainText('2026.10.0'); await expect(body(page).getByText('最新版本',{exact:true})).toHaveCount(0); await expect(body(page).getByText('发布日期',{exact:false})).toHaveCount(0); await expect(body(page).getByRole('button',{name:'检查更新'})).toHaveCount(0);});


test('账号保存期间回车不应重复提交',async({page})=>{await login(page); let release!:()=>void; let sent=0; const gate=new Promise<void>(resolve=>{release=resolve;}); await page.route('**/api/user/update',async route=>{sent++; await gate; await route.continue();}); await edit(page,'电话'); await field(page,'电话').locator('input').fill('13900009999'); try {await field(page,'电话').getByRole('button',{name:'保存'}).click(); await expect.poll(()=>sent).toBe(1); await field(page,'电话').locator('input').press('Enter'); await page.waitForTimeout(500); expect.soft(sent).toBe(1);} finally {release();} await expect(field(page,'电话')).toContainText('13900009999');});

test('品牌主图真实文件及预览核验',async({page})=>{const events:Array<{url:string;status:number;type:string}> = []; page.on('response',r=>{if(r.url().includes('/static/logo/main-logo.png')) events.push({url:r.url(),status:r.status(),type:r.headers()['content-type']||''});}); await login(page); await section(page,'品牌'); const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateMainLogo'); await upload(page,'品牌主图'); const result=await response; expect((await result.json()).data).toBe(true); const res=await page.request.get('/static/logo/main-logo.png'); expect(res.ok()).toBe(true); expect((await res.body()).equals(imageBytes)).toBe(true); await page.waitForTimeout(2000); const image=body(page).getByRole('img',{name:'品牌主图'}); const info=await image.evaluate((el:HTMLImageElement)=>({src:el.src,width:el.naturalWidth,complete:el.complete})); console.log('图片预览状态',JSON.stringify(info),'图片请求',JSON.stringify(events)); await page.screenshot({path:test.info().outputPath('设置-品牌-主图上传.png'),animations:'disabled'}); expect(info.width).toBeGreaterThan(0);});

test('品牌图片上传后切换子页面显示',async({page})=>{await login(page); await section(page,'品牌'); const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateMainLogo'); await upload(page,'品牌主图'); expect((await (await response).json()).data).toBe(true); await section(page,'通用'); await section(page,'品牌'); const img=body(page).getByRole('img',{name:'品牌主图'}); await expect.poll(()=>img.evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);});

test('损坏图片不应覆盖原品牌文件',async({page})=>{await login(page); await section(page,'品牌'); let response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateLogo'); await upload(page,'品牌LOGO'); expect((await (await response).json()).data).toBe(true); expect(readFileSync(path.join(logoDir,'logo.png')).equals(imageBytes)).toBe(true); response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateLogo'); await upload(page,'品牌LOGO',Buffer.from('invalid bytes'),'image/png'); await response; expect(readFileSync(path.join(logoDir,'logo.png')).equals(imageBytes)).toBe(true);});


test('品牌上传业务失败后可真实重试',async({page})=>{await login(page); await section(page,'品牌'); let fail=true; await page.route('**/api/config/updateMainLogo',async route=>{if(fail){fail=false; await route.fulfill({json:{code:500,msg:'模拟品牌上传失败',data:null}});}else await route.continue();}); await upload(page,'品牌主图'); await expect(page.getByText('模拟品牌上传失败')).toBeVisible(); expect(existsSync(path.join(logoDir,'main-logo.png'))).toBe(false); const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateMainLogo'); await upload(page,'品牌主图'); expect((await (await response).json()).data).toBe(true); expect(readFileSync(path.join(logoDir,'main-logo.png')).equals(imageBytes)).toBe(true);});

test('账号空密码被阻止，邮箱可清空',async({page})=>{await login(page); await edit(page,'密码'); await field(page,'密码').locator('input').fill(''); await field(page,'密码').getByRole('button',{name:'保存'}).click(); await expect(page.getByText('请输入密码',{exact:true})).toBeVisible(); await field(page,'密码').getByRole('button',{name:'取消'}).click(); let response=await save(page,'邮箱','test@example.test'); expect((await response.json()).data).toBe(true); await expect(field(page,'邮箱')).toContainText('test@example.test'); response=await save(page,'邮箱',''); expect((await response.json()).data).toBe(true); await expect(field(page,'邮箱')).toContainText('-'); expect(sql("SELECT CONCAT('[',IFNULL(email,'NULL'),']') FROM user WHERE id=1")).toBe('[]');});

test('普通用户可修改自己的资料，关于页无更新入口',async({page,browser,baseURL})=>{const headers=await login(page); const create=await page.request.post('/api/user/create',{headers,data:{username:'regular_profile',name:'普通账号',password:newPassword}}); expect((await create.json()).code).toBe(200); const context=await browser.newContext({baseURL}); await context.addInitScript(()=>localStorage.setItem('datavisool-i18n-locale','zh-CN')); const p=await context.newPage(); await p.goto('/login'); await p.getByLabel('用户名').fill('regular_profile'); await p.getByLabel('密码').fill(newPassword); await p.getByRole('button',{name:'登录',exact:true}).click(); await expect(p).toHaveURL(/\/home\/console$/); await p.goto('/home/setting'); await expect(field(p,'电话')).toBeVisible(); const result=await save(p,'电话','13912340000'); expect((await result.json()).data).toBe(true); await expect(field(p,'电话')).toContainText('13912340000'); expect(sql("SELECT phone FROM user WHERE username='regular_profile'")).toBe('13912340000'); await section(p,'关于'); await expect(body(p).getByRole('button',{name:'检查更新'})).toHaveCount(0); await context.close();});

test('普通用户不能绕过页面将密码修改为短密码',async({page,browser,baseURL})=>{const headers=await login(page); const create=await page.request.post('/api/user/create',{headers,data:{username:'weak_profile',name:'测试账号',password:newPassword}}); const id=String((await create.json()).data); const context=await browser.newContext({baseURL}); await context.addInitScript(()=>localStorage.setItem('datavisool-i18n-locale','zh-CN')); const p=await context.newPage(); await p.goto('/login'); await p.getByLabel('用户名').fill('weak_profile'); await p.getByLabel('密码').fill(newPassword); await p.getByRole('button',{name:'登录',exact:true}).click(); await expect(p).toHaveURL(/\/home\/console$/); const token=await p.evaluate(()=>JSON.parse(localStorage.getItem('DATAVISOOL_USER_INFO')||'{}').token); const encoded=await encryptApiPayload(p, {id, password: '123456'}); const result=await p.request.post('/api/user/update',{headers:{Authorization:`Bearer ${token}`},data:encoded}); expect((await result.json()).code).not.toBe(200); await context.close();});

test('品牌图片支持真实 JPEG 上传和浏览器预览',async({page})=>{await login(page); await section(page,'品牌'); const encoded=await page.evaluate(()=>{const canvas=document.createElement('canvas'); canvas.width=4; canvas.height=4; const ctx=canvas.getContext('2d')!; ctx.fillStyle='#2244aa'; ctx.fillRect(0,0,4,4); return canvas.toDataURL('image/jpeg').split(',')[1];}); const bytes=Buffer.from(encoded,'base64'); const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/config/updateLogo'); await upload(page,'品牌LOGO',bytes,'image/jpeg'); expect((await (await response).json()).data).toBe(true); expect(readFileSync(path.join(logoDir,'logo.png')).equals(bytes)).toBe(true); await expect.poll(()=>body(page).getByRole('img',{name:'品牌LOGO'}).evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);});

test('普通用户可修改密码且新密码生效',async({page,browser,baseURL})=>{const headers=await login(page); const create=await page.request.post('/api/user/create',{headers,data:{username:'password_profile',name:'测试账号',password:newPassword}}); expect((await create.json()).code).toBe(200); const context=await browser.newContext({baseURL}); await context.addInitScript(()=>localStorage.setItem('datavisool-i18n-locale','zh-CN')); const p=await context.newPage(); await p.goto('/login'); await p.getByLabel('用户名').fill('password_profile'); await p.getByLabel('密码').fill(newPassword); await p.getByRole('button',{name:'登录',exact:true}).click(); await expect(p).toHaveURL(/\/home\/console$/); await p.goto('/home/setting'); const result=await save(p,'密码','Regular-Password-47!'); expect((await result.json()).data).toBe(true); await context.close(); const next=await browser.newContext({baseURL}); await next.addInitScript(()=>localStorage.setItem('datavisool-i18n-locale','zh-CN')); const q=await next.newPage(); await q.goto('/login'); await q.getByLabel('用户名').fill('password_profile'); await q.getByLabel('密码').fill('Regular-Password-47!'); await q.getByRole('button',{name:'登录',exact:true}).click(); await expect(q).toHaveURL(/\/home\/console$/); await next.close();});

test('迟到的资料响应不会覆盖已经保存的显示名称', async ({page}) => {
    await signIn(page);
    const profilePath = '/api/user/getUser/1';
    const savedName = '资料加载期间保存的名称';
    let deliver!: () => void;
    const deferred = new Promise<void>(resolve => { deliver = resolve; });
    let originalName: string | undefined;
    await page.route(`**${profilePath}`, async route => {
        const oldProfile = await route.fetch();
        originalName = (await oldProfile.json()).data?.name;
        await deferred;
        await route.fulfill({response: oldProfile});
    }, {times: 1});

    try {
        await page.goto('/home/setting');
        await expect.poll(() => originalName).toBe('系统管理员');
        expect(await (await save(page, '显示名称', savedName)).json()).toMatchObject({code: 200, data: true});
        const name = field(page, '显示名称');
        await expect(name.getByText(savedName, {exact: true})).toBeVisible();

        const delivered = page.waitForResponse(response => new URL(response.url()).pathname === profilePath);
        deliver();
        const response = await delivered;
        expect((await response.json()).data.name).toBe(originalName);
        await page.evaluate(() => new Promise<void>(resolve => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }));
        await expect(name.getByText(savedName, {exact: true})).toBeVisible();
        await page.reload();
        await expect(name.getByText(savedName, {exact: true})).toBeVisible();
    } finally {
        deliver();
    }
});

test('允许保存并使用恰好 72 字节的多字节密码', async ({page, browser, baseURL}) => {
    await login(page);
    const exactLimit = '界'.repeat(23) + 'Az9';
    expect(Buffer.byteLength(exactLimit, 'utf8')).toBe(72);
    let passwordWrites = 0;
    page.on('request', request => {
        if (new URL(request.url()).pathname === '/api/user/update') passwordWrites++;
    });

    await edit(page, '密码');
    const passwordField = field(page, '密码');
    const input = passwordField.locator('input');
    const submit = passwordField.getByRole('button', {name: '保存'});
    await input.fill(exactLimit + '界');
    await submit.click();
    await expect(page.getByText('密码至少8个字符且不超过72字节', {exact: true})).toBeVisible();
    expect(passwordWrites).toBe(0);

    await input.fill(exactLimit);
    const [response] = await Promise.all([
        page.waitForResponse(result => new URL(result.url()).pathname === '/api/user/update'),
        submit.click(),
    ]);
    expect(await response.json()).toMatchObject({code: 200, data: true});
    expect(passwordWrites).toBe(1);
    const fresh = await browser.newPage({baseURL});
    try {
        await signIn(fresh, {username, password: exactLimit});
    } finally {
        await fresh.close();
    }
});

test('品牌主图和图标独立保存并出现在新会话的登录页和工作台', async ({page, browser, baseURL}) => {
    await page.setViewportSize({width: 1440, height: 900});
    await login(page);
    await section(page, '品牌');
    const assets = [
        {title: '品牌主图', endpoint: 'updateMainLogo', file: 'main-logo.png', width: 21, height: 7, tint: '#106145'},
        {title: '品牌LOGO', endpoint: 'updateLogo', file: 'logo.png', width: 9, height: 5, tint: '#264db2'},
    ];
    for (const {title, endpoint, file, width, height, tint} of assets) {
        const base64 = await page.evaluate(({width, height, tint}) => {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const image = canvas.getContext('2d')!;
            image.fillStyle = tint;
            image.fillRect(0, 0, width, height);
            return canvas.toDataURL('image/png').split(',')[1];
        }, {width, height, tint});
        const bytes = Buffer.from(base64, 'base64');
        const [saved] = await Promise.all([
            page.waitForResponse(response => new URL(response.url()).pathname === `/api/config/${endpoint}`),
            upload(page, title, bytes),
        ]);
        expect(await saved.json()).toMatchObject({code: 200, data: true});
        expect(readFileSync(path.join(logoDir, file)).equals(bytes)).toBe(true);
        await expect(body(page).getByRole('img', {name: title, exact: true})).toHaveJSProperty('naturalWidth', width);
    }
    const main = page.locator('.sidebar-brand-main');
    await expect(main).toBeVisible();
    await expect(main).toHaveJSProperty('naturalWidth', assets[0].width);

    const fresh = await browser.newPage({baseURL, viewport: {width: 1440, height: 900}});
    try {
        await fresh.goto('/login');
        const logo = fresh.locator('.login-brand img');
        await expect(logo).toBeVisible();
        await expect(logo).toHaveJSProperty('naturalWidth', assets[1].width);
        await signIn(fresh);
        await expect(fresh.locator('.sidebar-brand-main')).toHaveJSProperty('naturalWidth', assets[0].width);
        await fresh.setViewportSize({width: 700, height: 900});
        await expect(fresh.locator('.sidebar-brand-icon')).toHaveJSProperty('naturalWidth', assets[1].width);
    } finally {
        await fresh.close();
    }
});
