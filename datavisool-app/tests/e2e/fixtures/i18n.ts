/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {expect, type Locator, type Page} from '@playwright/test';

export async function switchLocale(page: Page, locale: 'zh-CN' | 'en-US') {
    await page.evaluate(async value => {
        const entry = '/src/bootstrap/startApplication.ts';
        const {startApplication} = await import(/* @vite-ignore */ entry);
        (await startApplication()).get('i18n').setLocale(value);
    }, locale);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
}

export async function untranslatedAttributes(region: Locator) {
    return region.evaluate(root =>
        [root, ...root.querySelectorAll('[aria-label], [title], [placeholder], img[alt]')].flatMap(element => {
            if (element.getClientRects().length === 0) return [];
            return ['aria-label', 'title', 'placeholder', 'alt'].flatMap(attribute => {
                const value = element.getAttribute(attribute);
                return value && /[\p{Script=Han}]/u.test(value) ? [{attribute, value}] : [];
            });
        }),
    );
}
