/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useGlobalMessage} from '@/shared/feedback/GlobalMessageContext.ts';
import {useRef} from 'react';
import {Down, Logout, User} from '@icon-park/react';
import {Avatar, Dropdown, type DropdownMenuItem} from '@datavisool/ui';
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import type {RouterService} from '@datavisool/sdk/plugin/contracts/router';
import {RoleType, type SessionService} from '@datavisool/sdk/plugin/contracts/session';
import type {WorkbenchAccountEntry} from '@datavisool/sdk/plugin/contracts/workbenchSidebar';
import type {WorkbenchPagesService} from '@datavisool/sdk/plugin/contracts/workbenchPages';
import {useScopedRequests, type ScopedRequest} from '@/util/useScopedRequests.ts';
import './WorkbenchSidebar.less';

interface WorkbenchAccountProps {
    readonly compact: boolean;
    readonly accountEntries: readonly WorkbenchAccountEntry[];
    readonly router: RouterService;
    readonly pathForPage: WorkbenchPagesService['pathFor'];
    readonly session: SessionService;
    readonly loginPath: string;
    readonly signal: AbortSignal;
    readonly canOperate: () => boolean;
}

export default function WorkbenchAccount({
    compact, accountEntries, router, pathForPage, session, loginPath, signal, canOperate,
}: WorkbenchAccountProps) {
    const globalMessage = useGlobalMessage();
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
            if (await session.logout(request.signal) && !request.signal.aborted) await router.navigate(loginPath);
        } catch {
            if (!request.signal.aborted) globalMessage.error(tx('退出失败，请重试'));
        } finally {
            request.finish();
            if (logoutRequest.current === request) logoutRequest.current = undefined;
        }
    };

    const accountItems: DropdownMenuItem[] = accountEntries.map(({pageKey, label}) => ({
        key: `account:${pageKey}`,
        label: tx(label),
        icon: <User style={{position: 'relative', top: 2}}/>,
        onClick: () => {
            if (canOperate() && !signal.aborted) void router.navigate(pathForPage(pageKey));
        },
    }));
    accountItems.push({
        key: 'logout',
        label: tx('退出登录'),
        icon: <Logout style={{position: 'relative', top: 2}}/>,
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
            <Down className="user-menu-chevron" theme="outline" size={14} fill="currentColor" aria-hidden="true"/>
        </div>
    );
}
