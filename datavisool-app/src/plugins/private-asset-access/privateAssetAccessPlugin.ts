/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {privateAssetAccessKey, type ResourceImpact} from '@datavisool/sdk/plugin/contracts/privateAssetAccess';
import {sessionKey, sessionChangedKey} from '@datavisool/sdk/plugin/contracts/session';

export function createPrivateAssetAccessPlugin(): Plugin {
    return {
        id: 'private-asset-access',
        name: '私有资源访问',
        description: '登录后准备浏览器文件凭证，查询删除资源对项目、模板和发布的影响。',
        logo: {type: 'icon', name: 'IconLock'},
        category: 'service',
        version: '0.1.0',
        requires: [sessionKey, backendRequestKey],
        provides: [privateAssetAccessKey],
        activate(context) {
            const session = context.get(sessionKey);
            const request = context.get(backendRequestKey);
            let token: string | undefined;
            let account: string | undefined;
            let activeRequest: AbortController | undefined;
            let pending: Promise<void> | undefined;
            let timer: number | undefined;

            function reset() {
                window.clearTimeout(timer);
                activeRequest?.abort();
                activeRequest = undefined;
                pending = undefined;
                token = undefined;
            }
            function checkAccount(remote = false) {
                const current = session.getUserInfo();
                const changedUser = account && current && account !== current.id;
                if (!changedUser && (!token || token === current?.token)) return;
                reset();
                if (location.pathname.startsWith('/release/')) return;
                if (changedUser || (remote && !current)) {
                    // Discard scripts and fonts from another account. For local logout the
                    // account plugin already navigates, so don't start a second navigation.
                    if (current) window.location.reload();
                    else window.location.replace('/login');
                } else if (current) {
                    void prepare().catch(() => { /* backend-request displays the failure */ });
                }
            }

            function prepare(): Promise<void> {
                const current = session.getUserInfo();
                if (pending && current?.token === token) return pending;
                reset();
                token = current?.token;
                account = current?.id;
                const controller = activeRequest = new AbortController();
                pending = request.postOrThrow<boolean>('/api/assets/session', {}, {signal: controller.signal})
                    .then(ok => {
                        if (!ok || !current?.token || session.getUserInfo()?.token !== current.token || controller.signal.aborted) {
                            throw new Error('登录已失效，请重新登录');
                        }
                        timer = window.setTimeout(() => {
                            pending = undefined;
                            void prepare().catch(() => { /* backend-request handles expired sessions */ });
                        }, 15 * 60 * 1000);
                    }).catch(error => {
                        if (activeRequest === controller) pending = undefined;
                        throw error;
                    });
                return pending;
            }
            const restored = () => checkAccount(true);
            context.onDispose(context.on(sessionChangedKey, source => checkAccount(source === 'storage')));
            window.addEventListener('pageshow', restored);
            context.onDispose(() => {
                reset();
                window.removeEventListener('pageshow', restored);
            });
            context.provide(privateAssetAccessKey, {
                prepare,
                impact: (type, ids, signal) => request.postOrThrow<ResourceImpact>('/api/assets/impact', {type, ids}, {signal}),
            });
        },
    };
}
