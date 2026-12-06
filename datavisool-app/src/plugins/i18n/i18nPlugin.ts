/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {i18nKey, localizedUiProviderKey, localeChangedKey, type I18nService, type LocaleCode} from '@datavisool/sdk/plugin/contracts/i18n';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn.js';
import {createLocalizedUiProvider} from './LocalizedUiProvider.tsx';
import {AVAILABLE_LOCALES, isLocaleCode, LOCALE_STORAGE_KEY, readInitialLocale} from './localePreference.ts';
import {translateText} from './translate.ts';

interface I18nPluginOptions {
    /** Expose the initial locale to the host's startup error screen. */
    readonly onInitialLocale?: (locale: LocaleCode) => void;
}

/**
 * 管理界面语言和词典。提供文案翻译、语言切换通知和 React 界面的语言配置。
 * @pluginDocs
 */
export function createI18nPlugin({onInitialLocale}: I18nPluginOptions = {}): Plugin {
    onInitialLocale?.(readInitialLocale());
    return {
        id: 'i18n',
        name: '国际化',
        description: '管理应用语言偏好，并为界面和组件提供翻译。',
        logo: {type: 'icon', name: 'IconGlobe'},
        category: 'system',
        version: '0.1.0',
        requires: [],
        provides: [i18nKey, localizedUiProviderKey],
        activate(context) {
            const browser = typeof window === 'undefined' ? undefined : window;
            const documentElement = browser?.document.documentElement;
            const previousDocumentLang = documentElement?.getAttribute('lang');
            let locale = readInitialLocale();
            let active = true;
            const previousDateLocale = dayjs.locale();
            const syncLocale = () => {
                dayjs.locale(locale === 'zh-CN' ? 'zh-cn' : 'en');
                if (documentElement) documentElement.lang = locale;
            };

            const service: I18nService = {
                availableLocales: AVAILABLE_LOCALES,
                getLocale: () => locale,
                translate: source => translateText(locale, source),
                subscribeLocale: listener => context.on(localeChangedKey, ({locale}) => listener(locale)),
                setLocale(nextLocale) {
                    if (!active || nextLocale === locale) return locale;
                    if (!isLocaleCode(nextLocale)) {
                        console.warn(`[i18n] unsupported locale: ${nextLocale}`);
                        return locale;
                    }
                    locale = nextLocale;
                    if (browser) {
                        try {
                            browser.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
                        } catch (error) {
                            console.warn('[i18n] persist locale failed', error);
                        }
                    }
                    syncLocale();
                    void context.emit(localeChangedKey, {locale}).catch(error => {
                        console.error('[i18n] locale change notification failed', error);
                    });
                    return locale;
                },
            };
            context.onStop({
                pause() { active = false; },
                cancel() { active = true; },
            });
            context.onDispose(() => {
                active = false;
                if (documentElement?.lang === locale) {
                    if (previousDocumentLang == null) documentElement.removeAttribute('lang');
                    else documentElement.lang = previousDocumentLang;
                }
                dayjs.locale(previousDateLocale);
            });
            syncLocale();

            context.provide(i18nKey, service);
            context.provide(localizedUiProviderKey, createLocalizedUiProvider(service));
        },
    };
}
