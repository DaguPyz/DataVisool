/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactNode} from 'react';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export interface GlobalModalOptions {
    readonly key?: string;
    readonly title?: ReactNode;
    readonly content?: ReactNode;
    readonly description?: ReactNode;
    readonly tone?: 'info' | 'success' | 'warning' | 'danger';
    readonly icon?: ReactNode;
    readonly okText?: ReactNode;
    readonly cancelText?: ReactNode;
    readonly okType?: 'default' | 'primary' | 'danger';
    readonly width?: number | string;
    readonly closable?: boolean;
    readonly maskClosable?: boolean;
    readonly keyboard?: boolean;
    readonly showCancel?: boolean;
    readonly footer?: ReactNode;
    readonly onOk?: () => void | boolean | Promise<void | boolean>;
    readonly onCancel?: () => void | boolean | Promise<void | boolean>;
    readonly afterClose?: () => void;
}

export interface GlobalModalService {
    confirm(options: GlobalModalOptions): string;
    confirmUntilAborted<T>(
        signal: AbortSignal,
        cancelled: T,
        createConfig: (finish: (result: T) => void) => GlobalModalOptions,
    ): Promise<T>;
    info(options: GlobalModalOptions): string;
    success(options: GlobalModalOptions): string;
    error(options: GlobalModalOptions): string;
    warning(options: GlobalModalOptions): string;
    /** Close the modal returned by an open call. */
    destroy(id: string): void;
}

export const globalModalKey = createServiceKey<GlobalModalService>('globalModal');

declare module '../../plugin.js' {
    interface PluginServices {
        globalModal: ServiceType<typeof globalModalKey>;
    }
}
