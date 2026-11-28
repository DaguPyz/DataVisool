/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconUser} from '@datavisool/icons';
import {observable} from 'mobx';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import type {} from '@datavisool/sdk/plugin/contracts/settings';
import type {} from '@datavisool/sdk/plugin/contracts/workbenchSidebar';
import {createWorkbenchRequests} from '@/shared/workbench/pageServices.ts';
import type {AccountSettingsState} from './AccountSettings.tsx';

const AccountSettings = lazy(() => import('./AccountSettings.tsx'));

export function createSettingsAccountPlugin(): Plugin {
    return {
        id: 'settings-account',
        version: '0.1.0',
        requires: ['backendRequest', 'globalMessage', 'session', 'settings', 'workbenchSidebar'],
        provides: [],
        activate(context) {
            const session = context.session;
            const requests = createWorkbenchRequests(context);
            const state = observable.object<AccountSettingsState>({profile: null, savingField: null}, {}, {deep: false});
            const withdraw = context.settings.registerSection({
                id: 'account', order: 10, title: '账号', subtitle: '当前登录账号信息', icon: <IconUser size={20}/>,
                View: () => <AccountSettings state={state} session={session} requests={requests}/>,
            });
            context.onStop({withdraw});
            const shortcut = context.workbenchSidebar.registerAccountEntries([{pageKey: 'setting', label: '账号设置'}]);
            context.onStop(shortcut);
            context.onDispose(shortcut.dispose);
        },
    };
}
