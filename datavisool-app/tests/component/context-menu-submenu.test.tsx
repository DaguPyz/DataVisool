/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {ComponentProps} from 'react';
import {fireEvent, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, test, vi} from 'vitest';
import ContextMenuPopup from '@/plugins/context-menu/ContextMenuPopup.tsx';

const domRect = (left: number, top: number, width: number, height: number) =>
    new DOMRect(left, top, width, height);
const submenu = (items: ComponentProps<typeof ContextMenuPopup>['entries']) => ({
    id: 'choose', type: 'submenu' as const, label: '选择图层', disabled: false, items,
});
const layer = {id: 'layer', label: '图层 A', disabled: false};
const renderMenu = (
    entries: ComponentProps<typeof ContextMenuPopup>['entries'],
    props: Partial<ComponentProps<typeof ContextMenuPopup>> = {},
    options?: Parameters<typeof render>[1],
) => render(<ContextMenuPopup anchor={{}} id="selector" label="画布操作" position={[20, 20]}
                               entries={entries} pendingKeys={new Set()} onSelect={() => undefined}
                               onDismiss={() => undefined} {...props}/>, options);

afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'innerWidth', {configurable: true, value: 1024});
    Object.defineProperty(window, 'innerHeight', {configurable: true, value: 768});
});

describe('ContextMenu submenus', () => {
    test('opens nested submenus and dispatches the leaf path only', () => {
        const select = vi.fn();
        renderMenu([submenu([{id: 'group', label: '分组图层', type: 'submenu', disabled: false, items: [layer]}])],
            {onSelect: select});
        fireEvent.mouseEnter(screen.getByRole('menuitem', {name: '选择图层'}));
        fireEvent.click(screen.getByRole('menuitem', {name: '选择图层'}));
        expect(select).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('menuitem', {name: '分组图层'}));
        expect(select).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('menuitem', {name: '图层 A'}));
        expect(select).toHaveBeenCalledExactlyOnceWith(['choose', 'group', 'layer']);
    });

    test('uses measured bounds for root and submenu viewport placement', () => {
        Object.defineProperty(window, 'innerWidth', {configurable: true, value: 700});
        Object.defineProperty(window, 'innerHeight', {configurable: true, value: 300});
        let anchorTop = 238;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
            if (this.classList.contains('context-menu-submenu')) return domRect(0, 0, 220, 80);
            if (this.classList.contains('context-menu-item')) return domRect(512, anchorTop, 180, 36);
            return domRect(0, 0, 180, 54);
        });

        renderMenu([submenu([layer])], {width: 180, position: [650, 295]});
        const root = screen.getByRole('menu', {name: '画布操作'});
        fireEvent.click(screen.getByRole('menuitem', {name: '选择图层'}));
        const child = screen.getByRole('menu', {name: '选择图层'});
        expect(root.style.left).toBe('512px');
        expect(root.style.top).toBe('238px');
        expect(child).toHaveClass('context-menu-submenu-open-left');
        expect(child.style.getPropertyValue('--context-submenu-left')).toBe('292px');
        expect(child.style.getPropertyValue('--context-submenu-top')).toBe('212px');

        anchorTop = 120;
        fireEvent.scroll(root);
        expect(child.style.getPropertyValue('--context-submenu-top')).toBe('112px');
    });

    test('portals root and submenu outside transformed and clipped designer ancestors', () => {
        const host = document.createElement('div');
        host.style.transform = 'translateZ(0)';
        host.style.overflow = 'hidden';
        document.body.append(host);
        const {unmount} = renderMenu([submenu([layer])], {}, {container: host});

        const root = screen.getByRole('menu', {name: '画布操作'});
        expect(root.parentElement).toBe(document.body);
        fireEvent.click(screen.getByRole('menuitem', {name: '选择图层'}));
        const child = screen.getByRole('menu', {name: '选择图层'});
        expect(child.parentElement).toBe(document.body);
        expect(root.contains(child)).toBe(false);

        unmount();
        host.remove();
    });
});
