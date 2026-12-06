/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconHelp} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {settingsKey} from '@datavisool/sdk/plugin/contracts/settings';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';

const AboutSettings = lazy(() => import('./AboutSettings.tsx'));

export function createSettingsAboutPlugin(): Plugin {
    return {
        id: 'settings-about',
        name: '关于',
        description: '在设置中展示应用版本、文档和声明。',
        logo: {type: 'icon', name: 'IconInfo'},
        category: 'workbench',
        version: '0.1.0',
        requires: [globalMessageKey, settingsKey],
        provides: [],
        activate(context) {
            const withdraw = context.get(settingsKey).registerSection({
                id: 'about', order: 40, title: '关于', subtitle: '版本信息、文档与声明', icon: <IconHelp size={20}/>,
                View: AboutSettings,
            });
            context.onStop({withdraw});
        },
    };
}
