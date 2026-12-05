/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconHelp} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {registerWorkbenchPage, workbenchIconProps} from '@/shared/workbench/registerWorkbenchPage.ts';
import {i18nKey, createI18nBinding} from '@datavisool/sdk/plugin/contracts/i18n';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {workbenchPagesKey} from '@datavisool/sdk/plugin/contracts/workbenchPages';

const MoreInfo = lazy(() => import('./MoreInfo.tsx'));

export function createHelpPlugin(): Plugin {
    return {
        id: 'help',
        name: '帮助',
        category: 'workbench',
        version: '0.1.0',
        requires: [globalMessageKey, i18nKey, workbenchPagesKey],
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
