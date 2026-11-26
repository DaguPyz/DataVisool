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
