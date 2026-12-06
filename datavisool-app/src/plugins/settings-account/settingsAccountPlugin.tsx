/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {IconUser} from '@datavisool/icons';
import {observable} from 'mobx';
import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {settingsKey} from '@datavisool/sdk/plugin/contracts/settings';
import {workbenchSidebarKey} from '@datavisool/sdk/plugin/contracts/workbenchSidebar';
import {createWorkbenchRequests} from '@/shared/workbench/pageServices.ts';
import type {AccountSettingsState} from './AccountSettings.tsx';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';

const AccountSettings = lazy(() => import('./AccountSettings.tsx'));

export function createSettingsAccountPlugin(): Plugin {
    return {
        id: 'settings-account',
        name: '账号设置',
        description: '在工作台查看和修改当前账号资料及登录密码。',
        logo: {type: 'icon', name: 'IconUser'},
        category: 'workbench',
        version: '0.1.0',
        requires: [backendRequestKey, globalMessageKey, sessionKey, settingsKey, workbenchSidebarKey],
        provides: [],
        activate(context) {
            const session = context.get(sessionKey);
            const requests = createWorkbenchRequests(context);
            const state = observable.object<AccountSettingsState>({profile: null, savingField: null}, {}, {deep: false});
            const withdraw = context.get(settingsKey).registerSection({
                id: 'account', order: 10, title: '账号', subtitle: '当前登录账号信息', icon: <IconUser size={20}/>,
                View: () => <AccountSettings state={state} session={session} requests={requests}/>,
            });
            context.onStop({withdraw});
            const shortcut = context.get(workbenchSidebarKey).registerAccountEntries([{pageKey: 'setting', label: '账号设置'}]);
            context.onStop(shortcut);
            context.onDispose(shortcut.dispose);
        },
    };
}
