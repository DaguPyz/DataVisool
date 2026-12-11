/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, test} from '@playwright/test';

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        const key = 'datavisool-i18n-locale';
        if (!localStorage.getItem(key)) localStorage.setItem(key, 'zh-CN');
        localStorage.setItem('DATAVISOOL_USER_INFO', JSON.stringify({
            id: 'i18n-fixture', username: 'tester', name: 'Test User', token: 'fixture-token', roles: ['ROLE_USER'],
        }));
    });
    await page.route('**/static/logo/**', route => route.fulfill({status: 404}));
    await page.route(url => url.pathname.startsWith('/api/') && url.pathname !== '/api/setup/status', route => route.fulfill({
        json: {code: 200, msg: '', data: null},
    }));
});

test('切换语言更新已接入的界面，直接写入页面的中文不被改写', async ({page}) => {
    await page.goto('/home/setting');
    const settingsMenu = page.locator('[class*="navCard"]');
    await settingsMenu.getByText('通用', {exact: true}).click();

    await page.evaluate(async () => {
        const runtimeModule = '/src/plugins/designer-runtime/internal/legacy-global/ComponentRuntime.ts';
        const {componentSdk, componentUI, exportComponentRuntime} = await import(/* @vite-ignore */ runtimeModule);
        exportComponentRuntime();

        const root = document.createElement('div');
        root.id = 'i18n-independent-root';
        document.body.append(root);
        const Consumer = () => {
            const {locale, translate} = componentUI.useDataVisoolUI();
            return window.React.createElement('output', null, `${locale}: ${translate?.('保存')}`);
        };
        await componentSdk.ComponentUtil.createAndRender(root, Consumer);

        const rawButton = document.createElement('button');
        rawButton.id = 'i18n-raw-button';
        rawButton.textContent = '选择工具';
        rawButton.title = '保存';
        rawButton.setAttribute('aria-label', '选择工具');
        document.body.append(rawButton);
    });

    const root = page.locator('#i18n-independent-root');
    const rawButton = page.locator('#i18n-raw-button');
    const select = page.locator('[class*="contentCard"]').getByRole('combobox');
    await expect(root).toHaveText('zh-CN: 保存');

    await select.click();
    await page.getByRole('option', {name: 'English', exact: true}).click();
    await expect(page.getByText('Interface language', {exact: true})).toBeVisible();
    await expect(page.locator('.home-primary-menu').getByRole('menuitem', {name: 'Console', exact: true})).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await expect(root).toHaveText('en-US: Save');
    await page.evaluate(async () => {
        const field = document.createElement('input');
        field.id = 'i18n-raw-input';
        field.placeholder = '选择工具';
        document.body.append(field);
        await new Promise<void>(resolve => setTimeout(resolve, 0));
    });
    await expect(rawButton).toHaveText('选择工具');
    await expect(rawButton).toHaveAttribute('title', '保存');
    await expect(rawButton).toHaveAttribute('aria-label', '选择工具');
    await expect(page.locator('#i18n-raw-input')).toHaveAttribute('placeholder', '选择工具');

    await select.click();
    await page.getByRole('option', {name: 'Simplified Chinese', exact: true}).click();
    await expect(root).toHaveText('zh-CN: 保存');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');

    await select.click();
    await page.getByRole('option', {name: 'English', exact: true}).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await page.reload();
    await settingsMenu.getByText('General', {exact: true}).click();
    await expect(page.getByText('Interface language', {exact: true})).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
});

test('停用应用恢复页面语言标记并保留语言偏好', async ({page}) => {
    await page.goto('/home/setting');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    const state = await page.evaluate(async () => {
        const appModule = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ appModule);
        const runtime = await startApplication();
        const i18n = runtime.get('i18n');
        i18n.setLocale('en-US');
        await runtime.stop();

        const localeAfterStop = i18n.setLocale('zh-CN');
        return {
            lang: document.documentElement.lang,
            locale: i18n.getLocale(),
            localeAfterStop,
            storedLocale: localStorage.getItem('datavisool-i18n-locale'),
        };
    });

    expect(state).toEqual({
        lang: 'en',
        locale: 'en-US',
        localeAfterStop: 'en-US',
        storedLocale: 'en-US',
    });
});
