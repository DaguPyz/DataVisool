/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';
import {createEventKey, type PluginContext} from '../../plugin.js';

export type LocaleCode = 'zh-CN' | 'en-US';

export interface I18nService {
    readonly availableLocales: readonly LocaleCode[];
    getLocale(): LocaleCode;
    translate(source: string): string;
    setLocale(locale: LocaleCode): LocaleCode;
    /** Subscribe through the plugin event bus; dispose when the consumer unmounts. */
    subscribeLocale(listener: (locale: LocaleCode) => void): () => void;
}

/** Emitted after the locale is updated. */
export const localeChangedKey = createEventKey<{readonly locale: LocaleCode}>('i18n/locale-changed');

declare module '../../plugin.js' {
    interface PluginServices {
        i18n: I18nService;
        /** Share the current locale and translation function with a React tree. */
        localizedUiProvider: ComponentType<{children: ReactNode}>;
    }
}

export interface I18nBinding {
    readonly i18n: I18nService;
    readonly subscribeLocale: (listener: (locale: LocaleCode) => void) => () => void;
}

/** Pass the capability and its Visloom subscription to code outside a plugin's activate callback. */
export function createI18nBinding(context: Pick<PluginContext, 'i18n' | 'on'>): I18nBinding {
    return {
        i18n: context.i18n,
        subscribeLocale: listener => context.on(localeChangedKey, ({locale}) => listener(locale)),
    };
}
