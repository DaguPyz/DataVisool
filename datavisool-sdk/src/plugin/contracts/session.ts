/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import { createServiceKey, type ServiceType, createEventKey } from '../../plugin.js';

export interface IUserInfo {
    id: string;
    name: string;
    username: string;
    avatar?: string;
    phone?: string;
    email?: string;
    token: string;
    roles: RoleType[];
}

export enum RoleType {
    SYSTEM_ADMIN = 'ROLE_SYSTEM_ADMIN',
    ADMIN = 'ROLE_ADMIN',
    USER = 'ROLE_USER'
}

export interface SessionService {
    getUserInfo(): IUserInfo | null;
    setUserInfo(userInfo: IUserInfo): void;
    removeUser(): void;
}

export const sessionKey = createServiceKey<SessionService>('session');

declare module '../../plugin.js' {
    interface PluginServices {
        session: ServiceType<typeof sessionKey>;
    }
}
export const sessionChangedKey = createEventKey<void | 'storage'>('app/session/changed');
