/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {getContext} from '@/visloom/index.ts';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import {useRef} from 'react';
import {IconChevronDown, IconLogOut, IconUser} from '@datavisool/icons';
import {Avatar, Dropdown, type DropdownMenuItem} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {RouterService} from '@datavisool/sdk/plugin/contracts/router';
import {BackendRequestError, type BackendRequestService} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {RoleType, type SessionService} from '@datavisool/sdk/plugin/contracts/session';
import type {WorkbenchAccountEntry} from '@datavisool/sdk/plugin/contracts/workbenchSidebar';
import type {WorkbenchPagesService} from '@datavisool/sdk/plugin/contracts/workbenchPages';
import {useScopedRequests, type ScopedRequest} from '@/util/useScopedRequests.ts';
import './WorkbenchAccount.less';

interface WorkbenchAccountProps {
    readonly compact: boolean;
    readonly accountEntries: readonly WorkbenchAccountEntry[];
    readonly router: RouterService;
    readonly backendRequest: BackendRequestService;
    readonly pathForPage: WorkbenchPagesService['pathFor'];
    readonly session: SessionService;
    readonly loginPath: string;
    readonly signal: AbortSignal;
    readonly canOperate: () => boolean;
}

export default function WorkbenchAccount({
    compact, accountEntries, router, backendRequest, pathForPage, session, loginPath, signal, canOperate,
}: WorkbenchAccountProps) {
    const globalMessage = getContext().get(globalMessageKey);
    const tx = useDataVisoolUITranslate();
    const userInfo = session.getUserInfo();
    const roles = userInfo?.roles ?? [];
    const userRoleLabel = roles.some(role => role === RoleType.SYSTEM_ADMIN || role === RoleType.ADMIN)
        ? tx('管理员') : tx('用户');
    const beginRequest = useScopedRequests(signal, canOperate);
    const logoutRequest = useRef<ScopedRequest>();

    const handleLogout = async () => {
        if (logoutRequest.current && !logoutRequest.current.signal.aborted) return;
        const request = beginRequest();
        if (!request) return;
        logoutRequest.current = request;
        try {
            const owner = session.getUserInfo();
            if (owner?.token) {
                try {
                    await backendRequest.postOrThrow('/api/authenticate/logout', {}, {
                        signal: request.signal, suppressErrorMessage: true, handleSessionExpiry: false,
                    });
                } catch (error) {
                    if (!(error instanceof BackendRequestError) || error.code !== 10002) throw error;
                }
                const current = session.getUserInfo();
                if (request.signal.aborted || current?.id !== owner.id || current.token !== owner.token) return;
                session.removeUser();
            }
            if (!request.signal.aborted) await router.navigate(loginPath);
        } catch (error) {
            if (!request.signal.aborted && !(error instanceof Error && error.name === 'AbortError'))
                globalMessage.error(tx('退出失败，请重试'));
        } finally {
            request.finish();
            if (logoutRequest.current === request) logoutRequest.current = undefined;
        }
    };

    const accountItems: DropdownMenuItem[] = accountEntries.map(({pageKey, label}) => ({
        key: `account:${pageKey}`,
        label: tx(label),
        icon: <IconUser style={{position: 'relative', top: 2}}/>,
        onClick: () => {
            if (canOperate() && !signal.aborted) void router.navigate(pathForPage(pageKey));
        },
    }));
    accountItems.push({
        key: 'logout',
        label: tx('退出登录'),
        icon: <IconLogOut style={{position: 'relative', top: 2}}/>,
        onClick: handleLogout,
    });

    return (
        <div className={compact ? 'user-info is-compact' : 'user-info'}>
            <Dropdown menu={{items: accountItems}} trigger={['hover', 'click']} placement="topLeft">
                <button className="home-user-avatar-trigger" type="button" aria-label={tx('账号菜单')}>
                    <Avatar className="home-user-avatar" src={userInfo?.avatar} alt="avatar">
                        {(userInfo?.username || 'DV').slice(0, 2).toUpperCase()}
                    </Avatar>
                </button>
            </Dropdown>
            <div className="user-info-copy">
                <strong>{userInfo?.username || tx('用户')}</strong>
                <span>{userRoleLabel}</span>
            </div>
            <IconChevronDown className="user-menu-chevron" size={14} aria-hidden="true"/>
        </div>
    );
}
