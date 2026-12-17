/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';
import {editor, login, open, setup} from './editor-dock/support';

setup();

test('工作台窄屏可通过键盘搜索、清空并切换插件视图', async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    const headers = await login(page);
    const response = await page.request.get('/api/app-plugins', {headers});
    const {code, data: installed} = await response.json();
    expect(code).toBe(200);
    await page.goto('/home/plugins');
    await expect(page.getByRole('heading', {name: '插件管理', exact: true})).toBeVisible();
    const search = page.getByLabel('搜索插件');
    await search.pressSequentially('no-match-' + Date.now());
    await expect(page.getByText(installed.length ? '没有匹配的插件' : '暂无已安装的插件')).toBeVisible();
    await search.press('Tab');
    const clear = page.getByRole('button', {name: '清空输入'});
    await expect(clear).toBeFocused();
    await clear.press('Enter');
    await expect(search).toHaveValue('');

    const card = page.getByRole('button', {name: '卡片视图', exact: true});
    await card.press('Space');
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(`共 ${installed.length} 条`, {exact: true})).toBeVisible();
    if (installed.length) await expect(page.getByRole('article').first()).toBeVisible();
    else await expect(page.getByText('暂无已安装的插件')).toBeVisible();
    const list = page.getByRole('button', {name: '列表视图', exact: true});
    await list.press('Enter');
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    if (installed.length) await expect(page.getByRole('list', {name: '插件'}).getByRole('listitem').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
});

test('画布和蓝图可通过键盘切换，页签方向键循环并同步焦点', async ({page}) => {
    await editor(page);
    const toBlueprint = page.getByRole('button', {name: '打开蓝图编辑器', exact: true});
    await toBlueprint.press('Enter');
    const tablist = page.getByRole('tablist', {name: '蓝图页面'});
    await expect(tablist).toBeVisible();
    const existing = await tablist.getByRole('tab').count();
    await page.getByRole('button', {name: '新增页面', exact: true}).press('Enter');
    await page.getByRole('button', {name: '新增页面', exact: true}).press('Space');
    const tabs = tablist.getByRole('tab');
    await expect(tabs).toHaveCount(existing + 2);

    const last = tabs.last();
    const first = tabs.first();
    await expect(last).toHaveAttribute('aria-selected', 'true');
    await last.press('ArrowRight');
    await expect(first).toBeFocused();
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await expect(last).toHaveAttribute('tabindex', '-1');
    await first.press('End');
    await expect(last).toBeFocused();
    await expect(last).toHaveAttribute('aria-selected', 'true');
    await last.press('Home');
    await expect(first).toBeFocused();

    await page.getByRole('button', {name: '返回编辑器', exact: true}).press('Enter');
    await expect(page.locator('#designer-ds-content')).toBeVisible();
    await expect(tablist).toHaveCount(0);
    await expect(toBlueprint).toBeVisible();
});

test('重复切换画布和蓝图时保持同一项目内容并记录切换耗时', async ({page}, testInfo) => {
    const {id} = await editor(page);
    const pageErrors: string[] = [];
    const measurements: Array<{blueprintMs: number; editorMs: number}> = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await open(page, '添加基础文本');
    const text = page.locator('#designer-ds-content .base-text-component');
    await expect(text).toHaveCount(1);
    for (let cycle = 0; cycle < 8; cycle++) {
        const openStarted = performance.now();
        await open(page, '打开蓝图编辑器');
        await expect(page.getByRole('tablist', {name: '蓝图页面'})).toBeVisible();
        const blueprintMs = Math.round(performance.now() - openStarted);

        const returnStarted = performance.now();
        await open(page, '返回编辑器');
        await expect(text).toBeVisible();
        await expect(text).toHaveCount(1);
        await expect(page.getByRole('tablist', {name: '蓝图页面'})).toHaveCount(0);
        expect(new URL(page.url()).searchParams.get('id')).toBe(id);
        measurements.push({blueprintMs, editorMs: Math.round(performance.now() - returnStarted)});
    }
    expect(pageErrors).toEqual([]);
    await testInfo.attach('工作区切换耗时', {contentType: 'application/json', body: JSON.stringify(measurements)});
});
