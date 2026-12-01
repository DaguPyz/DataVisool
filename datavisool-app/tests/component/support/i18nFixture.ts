/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {I18nService} from '@datavisool/sdk/plugin/contracts/i18n';

export const identityI18n: I18nService = {
    availableLocales: ['zh-CN', 'en-US'],
    getLocale: () => 'zh-CN',
    translate: source => source,
    setLocale: locale => locale,
    subscribeLocale: () => () => {},
};
