/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useSyncExternalStore, type ReactNode} from 'react';
import {DataVisoolUIProvider} from '@datavisool/ui';
import type {I18nService} from '@datavisool/sdk/plugin/contracts/i18n';

export function createLocalizedUiProvider(i18n: I18nService) {
    return function LocalizedUiProvider({children}: {children: ReactNode}) {
        const locale = useSyncExternalStore(i18n.subscribeLocale, i18n.getLocale);
        return <DataVisoolUIProvider locale={locale} translate={i18n.translate}>{children}</DataVisoolUIProvider>;
    };
}
