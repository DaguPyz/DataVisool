/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import { sessionKey, sessionChangedKey, type IUserInfo } from '@datavisool/sdk/plugin/contracts/session';
import {bindLegacySession} from '@/util/AuthTools.ts';
import type {Plugin} from '@datavisool/sdk/plugin';

const USER_INFO_KEY = 'DATAVISOOL_USER_INFO';

export function createSessionPlugin(): Plugin {
    return {
        id: 'session',
        name: '登录会话',
        description: '保存并更新当前登录账号、凭证和角色信息。',
        logo: {type: 'icon', name: 'IconContact'},
        category: 'system',
        version: '0.1.0',
        requires: [],
        provides: [sessionKey],
        activate(context) {
            const notifyChanged = (source?: 'storage') => {
                void context.emit(sessionChangedKey, source).catch(error => console.error('Session update notification failed.', error));
            };
            const getUserInfo = () => {
                const storedUser = localStorage.getItem(USER_INFO_KEY);
                return storedUser === null ? null : JSON.parse(storedUser) as IUserInfo;
            };
            const removeUser = () => {
                localStorage.removeItem('token');
                localStorage.removeItem(USER_INFO_KEY);
                notifyChanged();
            };

            context.provide(sessionKey, {
                getUserInfo,
                setUserInfo(userInfo) {
                    localStorage.setItem(USER_INFO_KEY, JSON.stringify(userInfo));
                    notifyChanged();
                },
                removeUser,
            });
            const onStorage = (event: StorageEvent) => {
                if (event.key === USER_INFO_KEY || event.key === null) notifyChanged('storage');
            };
            window.addEventListener('storage', onStorage);
            context.onDispose(() => window.removeEventListener('storage', onStorage));
            context.onDispose(bindLegacySession(() => context.get(sessionKey)));
        },
    };
}
