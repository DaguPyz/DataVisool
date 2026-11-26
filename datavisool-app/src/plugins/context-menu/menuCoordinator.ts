/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {observable, runInAction} from 'mobx';
import type {ContextMenuScope} from '@datavisool/sdk/plugin/contracts/contextMenu';

export interface ActiveContextMenu {
    readonly scope?: ContextMenuScope;
    close(): void;
}

export function createMenuCoordinator() {
    const active = observable.box<ActiveContextMenu | undefined>(undefined, {deep: false});
    let accepting = true;
    const release = (menu: ActiveContextMenu) => {
        if (active.get() === menu) runInAction(() => active.set(undefined));
    };
    const closeAll = (scope?: ContextMenuScope) => {
        const current = active.get();
        if (!current || (scope && current.scope !== scope)) return;
        release(current);
        current.close();
    };
    return {
        isAccepting: () => accepting,
        isOpen: (scope: ContextMenuScope) => active.get()?.scope === scope,
        activate(menu: ActiveContextMenu) {
            if (!accepting) return false;
            const previous = active.get();
            runInAction(() => active.set(menu));
            previous?.close();
            return true;
        },
        release,
        closeAll,
        pause() { accepting = false; closeAll(); },
        resume() { accepting = true; },
    };
}

export type MenuCoordinator = ReturnType<typeof createMenuCoordinator>;

export function createContextMenuScope(coordinator: MenuCoordinator, canOpen: () => boolean = () => true): ContextMenuScope {
    let pressed = false;
    let dragging = false;
    let suppressNext = false;
    let pending: (() => void) | undefined;
    const accepting = () => coordinator.isAccepting() && canOpen();
    const close = () => {
        pending = undefined;
        coordinator.closeAll(scope);
    };
    const reset = () => {
        pressed = false;
        dragging = false;
        suppressNext = false;
        close();
    };
    const scope: ContextMenuScope = {
        isOpen: () => coordinator.isOpen(scope),
        close,
        reset,
        beginRightPress() {
            if (!accepting()) return;
            reset();
            pressed = true;
        },
        startRightDrag() {
            if (!accepting() || !pressed) return;
            dragging = true;
            suppressNext = true;
            close();
        },
        endRightPress(dragged) {
            const wasPressed = pressed;
            const open = pending;
            pressed = false;
            dragging = false;
            pending = undefined;
            if (dragged || !accepting()) {
                if (wasPressed) suppressNext = true;
                coordinator.closeAll(scope);
                return;
            }
            suppressNext = false;
            open?.();
        },
        deferPointerOpen(open) {
            if (!accepting() || dragging) return true;
            if (suppressNext) {
                suppressNext = false;
                return true;
            }
            if (!pressed) return false;
            pending = open;
            return true;
        },
    };
    return scope;
}
