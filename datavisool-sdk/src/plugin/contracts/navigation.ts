/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ComponentType, ReactNode} from 'react';
import type {RoleType} from './session.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface NavigationMenuGroup {
    readonly key: string;
    readonly label: string;
    readonly order: number;
    readonly icon?: ReactNode;
}

export interface NavigationMenuEntry {
    /** 已向 workbenchPages 登记的页面键。 */
    readonly pageKey: string;
    readonly label: string;
    readonly order: number;
    readonly icon?: ReactNode;
    readonly group?: NavigationMenuGroup;
    /** 存在匹配角色时显示。省略时向所有用户展示。 */
    readonly roles?: readonly RoleType[];
}

export interface NavigationProps {
    /** 启用图标导航。省略时使用导航的响应式布局。 */
    readonly compact?: boolean;
    /** 可在执行跳转前播放过场。过场结束或取消后都应结束返回的 Promise。 */
    readonly runTransition?: (navigate: () => Promise<void>) => Promise<void>;
}

export interface NavigationService {
    readonly Navigation: ComponentType<NavigationProps>;
}

export const navigationKey = createServiceKey<NavigationService>('navigation');

declare module '../../plugin.js' {
    interface PluginServices {
        navigation: ServiceType<typeof navigationKey>;
    }
}
