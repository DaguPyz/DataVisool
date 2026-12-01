/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconHelp} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {createI18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';

const MoreInfo = lazy(() => import('./MoreInfo.tsx'));

export function createHelpPlugin(): Plugin {
    return {
        id: 'help',
        version: '0.1.0',
        requires: ['globalMessage', 'i18n', 'workbenchPages'],
        provides: [],
        activate(context) {
            const i18n = createI18nBinding(context);
            registerWorkbenchPage(context, {
                key: 'more', render: () => <MoreInfo {...i18n}/>,
                menu: {label: '帮助', order: 100, icon: <IconHelp {...workbenchIconProps}/>},
            });
        },
    };
}
