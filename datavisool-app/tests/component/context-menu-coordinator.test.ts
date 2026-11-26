/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {expect, test, vi} from 'vitest';
import {createContextMenuScope, createMenuCoordinator} from '@/plugins/context-menu/menuCoordinator.ts';

test('only the active menu stays open when another region opens or a stale region releases it', () => {
    const coordinator = createMenuCoordinator();
    const first = createContextMenuScope(coordinator);
    const second = createContextMenuScope(coordinator);
    const oldMenu = {scope: first, close: vi.fn()};
    const currentMenu = {scope: second, close: vi.fn()};
    coordinator.activate(oldMenu);
    expect(first.isOpen()).toBe(true);
    coordinator.activate(currentMenu);
    coordinator.release(oldMenu);
    expect(oldMenu.close).toHaveBeenCalledOnce();
    expect(first.isOpen()).toBe(false);
    expect(second.isOpen()).toBe(true);
    first.close();
    expect(currentMenu.close).not.toHaveBeenCalled();
    coordinator.pause();
    expect(currentMenu.close).toHaveBeenCalledOnce();
    expect(second.isOpen()).toBe(false);
    expect(coordinator.activate(currentMenu)).toBe(false);
});

test('resolves a queued right click after release and cancels it on drags or scene reset', () => {
    const coordinator = createMenuCoordinator();
    const scope = createContextMenuScope(coordinator);
    const open = vi.fn();
    scope.beginRightPress();
    expect(scope.deferPointerOpen(open)).toBe(true);
    expect(open).not.toHaveBeenCalled();
    scope.endRightPress(false);
    expect(open).toHaveBeenCalledOnce();

    scope.beginRightPress();
    expect(scope.deferPointerOpen(open)).toBe(true);
    scope.startRightDrag();
    scope.endRightPress(true);
    expect(scope.deferPointerOpen(open)).toBe(true);
    expect(scope.deferPointerOpen(open)).toBe(false);
    expect(open).toHaveBeenCalledOnce();

    scope.beginRightPress();
    expect(scope.deferPointerOpen(open)).toBe(true);
    scope.reset();
    scope.endRightPress(false);
    expect(open).toHaveBeenCalledOnce();
});
