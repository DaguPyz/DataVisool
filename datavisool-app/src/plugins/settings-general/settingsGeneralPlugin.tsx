/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconSettings} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/settings';
import type {} from '@datavisool/sdk/plugin/contracts/i18n';

const GeneralSettings = lazy(() => import('./GeneralSettings.tsx'));

export function createSettingsGeneralPlugin(): Plugin {
    return {
        id: 'settings-general',
        version: '0.1.0',
        requires: ['globalMessage', 'i18n', 'settings'],
        provides: [],
        activate(context) {
            const {i18n} = context;
            const withdraw = context.settings.registerSection({
                id: 'general', order: 20, title: '通用', subtitle: '外观、性能、缓存与基础偏好', icon: <IconSettings size={20}/>,
                View: () => <GeneralSettings i18n={i18n}/>,
            });
            context.onStop({withdraw});
        },
    };
}
