/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {lazy} from 'react';
import type {Plugin} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {routerKey} from '@datavisool/sdk/plugin/contracts/router';
import {sessionKey} from '@datavisool/sdk/plugin/contracts/session';

interface LoginPluginOptions {
    /** 宿主指定的登录成功跳转地址。 */
    readonly successPath: string;
}

/** @publicRoutes */
const loginRoutes = [
    {id: 'login:root', path: '/'},
    {id: 'login:form', path: '/login'},
] as const;

/**
 * 提供工作台登录入口。登录成功后通过会话能力保存会话，再跳转到宿主指定的页面。
 * 应用关闭时取消进行中的登录请求并撤销路由登记。
 * @pluginDocs
 */
export function createLoginPlugin({successPath}: LoginPluginOptions): Plugin {
    const Login = lazy(() => import('./Login.tsx'));

    return {
        id: 'login',
        name: '登录',
        description: '提供登录页面，并在验证账号后建立登录会话。',
        logo: {type: 'icon', name: 'IconUnlock'},
        category: 'system',
        version: '0.1.0',
        requires: [backendRequestKey, routerKey, sessionKey],
        provides: [],
        activate(context) {
            let acceptingLogins = true;
            let requests = new AbortController();
            const getRequestSignal = () => acceptingLogins ? requests.signal : null;
            const router = context.get(routerKey);
            const session = context.get(sessionKey);
            const renderLogin = () => <Login backendRequest={context.get(backendRequestKey)} session={session} getRequestSignal={getRequestSignal}
                                             onLoginSuccess={() => router.navigate(successPath)}/>;
            const registration = router.registerRoutes(
                loginRoutes.map(route => ({...route, render: renderLogin})),
                [successPath],
            );
            context.onStop({
                pause() {
                    acceptingLogins = false;
                },
                prepare(scope) {
                    registration.prepare(scope);
                    requests.abort();
                },
                cancel() {
                    if (requests.signal.aborted) requests = new AbortController();
                    acceptingLogins = true;
                },
            });
            context.onDispose(registration.dispose);
            context.onDispose(() => requests.abort());
        },
    };
}
