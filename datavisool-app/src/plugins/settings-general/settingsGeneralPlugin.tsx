/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconSettings} from '@datavisool/icons';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {settingsKey} from '@datavisool/sdk/plugin/contracts/settings';
import {i18nKey} from '@datavisool/sdk/plugin/contracts/i18n';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';

const GeneralSettings = lazy(() => import('./GeneralSettings.tsx'));

export function createSettingsGeneralPlugin(): Plugin {
    return {
        id: 'settings-general',
        name: '通用设置',
        description: '管理语言、外观、性能和缓存等应用偏好。',
        logo: {type: 'icon', name: 'IconSliders'},
        category: 'workbench',
        version: '0.1.0',
        requires: [globalMessageKey, i18nKey, settingsKey],
        provides: [],
        activate(context) {
            const i18n = context.get(i18nKey);
            const withdraw = context.get(settingsKey).registerSection({
                id: 'general', order: 20, title: '通用', subtitle: '外观、性能、缓存与基础偏好', icon: <IconSettings size={20}/>,
                View: () => <GeneralSettings i18n={i18n}/>,
            });
            context.onStop({withdraw});
        },
    };
}
