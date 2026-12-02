/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {ReactElement, ReactNode} from 'react';
import {createServiceKey, type ServiceType} from '../../plugin.js';

type Condition<T> = boolean | ((context: T) => boolean);
interface EntryBase<T> {
    readonly id: string;
    readonly visible?: Condition<T>;
}

export interface ContextMenuAction<T> extends EntryBase<T> {
    readonly type?: 'action';
    readonly label: string;
    readonly icon?: ReactNode;
    readonly shortcut?: ReactNode;
    readonly disabled?: Condition<T>;
    readonly className?: string;
    readonly restoreFocus?: boolean;
    onSelect(context: T): unknown;
}

export type ContextMenuEntry<T = undefined> = ContextMenuAction<T>
    | (EntryBase<T> & {readonly type: 'separator'})
    | (EntryBase<T> & {readonly type: 'group'; readonly label?: string; readonly items: readonly ContextMenuEntry<T>[]})
    | (EntryBase<T> & {
        readonly type: 'submenu';
        readonly label: string;
        readonly icon?: ReactNode;
        readonly disabled?: Condition<T>;
        readonly items: readonly ContextMenuEntry<T>[];
    });

export type ContextMenuItems<T> = readonly ContextMenuEntry<T>[] | ((context: T) => readonly ContextMenuEntry<T>[]);

export interface ContextMenuTrigger {
    /** Position in browser client coordinates, also used as the menu anchor. */
    readonly position: readonly [number, number];
    readonly target: Element;
    readonly region: HTMLElement;
    readonly source: 'pointer' | 'keyboard';
}

/** Allows an owner to query or close the current menu across its regions. */
export interface ContextMenuScope {
    isOpen(): boolean;
    close(): void;
}

export interface ContextMenuWrapperProps<T = undefined> {
    /** The trigger must forward DOM attributes, events, and its ref. */
    readonly children: ReactElement;
    readonly label: string;
    readonly items: ContextMenuItems<T>;
    readonly context?: T;
    /** Captures the operation target once per opening. Return undefined to leave the native menu available. */
    readonly resolveContext?: (trigger: ContextMenuTrigger) => T | undefined;
    readonly scope?: ContextMenuScope;
    /** Return true to defer or consume this pointer request. The owner may call open later. */
    readonly deferPointerOpen?: (open: () => void) => boolean;
    readonly mode?: 'custom' | 'native';
    readonly disabled?: boolean;
    readonly className?: string;
    readonly width?: number;
    onActionError?(error: unknown): void;
}

export interface ContextMenuService {
    readonly ContextMenuWrapper: <T = undefined>(props: ContextMenuWrapperProps<T>) => ReactElement;
    createScope(): ContextMenuScope;
    closeAll(): void;
}

export const contextMenuKey = createServiceKey<ContextMenuService>('contextMenu');

declare module '../../plugin.js' {
    interface PluginServices {
        contextMenu: ServiceType<typeof contextMenuKey>;
    }
}
