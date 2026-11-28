/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconHelp} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/settings';

const AboutSettings = lazy(() => import('./AboutSettings.tsx'));

export function createSettingsAboutPlugin(): Plugin {
    return {
        id: 'settings-about',
        version: '0.1.0',
        requires: ['globalMessage', 'settings'],
        provides: [],
        activate(context) {
            const withdraw = context.settings.registerSection({
                id: 'about', order: 40, title: '关于', subtitle: '版本信息、文档与声明', icon: <IconHelp size={20}/>,
                View: AboutSettings,
            });
            context.onStop({withdraw});
        },
    };
}
