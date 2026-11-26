/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import type {ResolvedAction} from './menuModel.ts';
import './ContextMenu.less';

const viewportMargin = 8;
const submenuWidth = 220;
const rootPath: readonly string[] = [];

const pathKey = (path: readonly string[]) => JSON.stringify(path);
const isOpenPath = (open: readonly string[], path: readonly string[]) =>
    path.length <= open.length && path.every((part, index) => part === open[index]);
const clamp = (position: number, size: number, viewportSize: number) =>
    Math.max(viewportMargin, Math.min(position, viewportSize - size - viewportMargin));

function positionSubmenu(submenu: HTMLElement, anchor: HTMLElement) {
    const parent = anchor.getBoundingClientRect();
    const bounds = submenu.getBoundingClientRect();
    const width = bounds.width || submenuWidth;
    const opensLeft = parent.right + width > window.innerWidth - viewportMargin
        && parent.left - width >= viewportMargin;
    const left = clamp(opensLeft ? parent.left - width : parent.right, width, window.innerWidth);
    const top = clamp(parent.top - 8, bounds.height, window.innerHeight);
    submenu.classList.toggle('context-menu-submenu-open-left', opensLeft);
    submenu.style.setProperty('--context-submenu-left', `${left}px`);
    submenu.style.setProperty('--context-submenu-top', `${top}px`);
}

const menuItems = (menu: HTMLElement) => Array.from(
    menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'),
);
const focusFirst = (menu: HTMLElement) => (menuItems(menu)[0] ?? menu).focus({preventScroll: true});

type MenuDisplayEntry = Pick<ResolvedAction<unknown>, 'id' | 'type' | 'label' | 'icon' | 'shortcut' | 'disabled' | 'className'>
    | {readonly id: string; readonly type: 'separator'}
    | {readonly id: string; readonly type: 'group'; readonly label?: string; readonly items: readonly MenuDisplayEntry[]}
    | {readonly id: string; readonly type: 'submenu'; readonly label: string; readonly icon?: ReactNode;
        readonly disabled: boolean; readonly items: readonly MenuDisplayEntry[]};

interface PopupProps {
    readonly anchor: object;
    readonly position: readonly [number, number];
    readonly label: string;
    readonly className?: string;
    readonly width?: number;
    readonly id: string;
    readonly entries: readonly MenuDisplayEntry[];
    readonly pendingKeys: ReadonlySet<string>;
    onSelect(path: readonly string[]): void;
    onDismiss(restoreFocus: boolean): void;
}

export default function ContextMenuPopup({
    anchor, position, label, className, width = 160, id, entries, pendingKeys, onSelect, onDismiss,
}: PopupProps) {
    const root = useRef<HTMLDivElement>(null);
    const itemRefs = useRef(new Map<string, HTMLDivElement>());
    const submenuRefs = useRef(new Map<string, HTMLDivElement>());
    const focusSubmenu = useRef<string>();
    const [openPath, setOpenPath] = useState(rootPath);
    const [x, y] = position;

    useLayoutEffect(() => {
        setOpenPath(rootPath);
        focusSubmenu.current = undefined;
        if (root.current) focusFirst(root.current);
    }, [anchor]);

    useLayoutEffect(() => {
        const updateSubmenus = () => {
            for (const [key, submenu] of submenuRefs.current) {
                const item = itemRefs.current.get(key);
                if (item) positionSubmenu(submenu, item);
            }
        };
        const update = () => {
            const container = root.current;
            if (!container) return;
            const bounds = container.getBoundingClientRect();
            container.style.left = `${clamp(x, bounds.width, window.innerWidth)}px`;
            container.style.top = `${clamp(y, bounds.height, window.innerHeight)}px`;
            updateSubmenus();
        };
        update();
        const submenu = focusSubmenu.current && submenuRefs.current.get(focusSubmenu.current);
        if (submenu) {
            focusSubmenu.current = undefined;
            focusFirst(submenu);
        }
        window.addEventListener('resize', update);
        document.addEventListener('scroll', updateSubmenus, true);
        return () => {
            window.removeEventListener('resize', update);
            document.removeEventListener('scroll', updateSubmenus, true);
        };
    }, [entries, openPath, width, x, y]);

    const openSubmenu = (path: readonly string[], moveFocus: boolean) => {
        if (moveFocus) {
            const key = pathKey(path);
            const submenu = submenuRefs.current.get(key);
            if (submenu) focusFirst(submenu);
            else focusSubmenu.current = key;
        }
        setOpenPath(path);
    };

    const navigate = (
        event: KeyboardEvent<HTMLDivElement>,
        submenuPath?: readonly string[],
        parentMenuPath = rootPath,
    ) => {
        event.stopPropagation();
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === 'Escape' || event.key === 'Tab') {
            if (event.key === 'Escape') event.preventDefault();
            onDismiss(true);
            return;
        }
        if (event.key === 'ArrowLeft' && submenuPath) {
            event.preventDefault();
            setOpenPath(parentMenuPath);
            itemRefs.current.get(pathKey(submenuPath))?.focus({preventScroll: true});
            return;
        }
        const items = menuItems(event.currentTarget);
        if (!items.length) return;
        const current = items.indexOf(document.activeElement as HTMLElement);
        let next: number;
        switch (event.key) {
            case 'ArrowDown': next = (current + 1) % items.length; break;
            case 'ArrowUp': next = current < 0 ? items.length - 1 : (current + items.length - 1) % items.length; break;
            case 'Home': next = 0; break;
            case 'End': next = items.length - 1; break;
            default: return;
        }
        event.preventDefault();
        items[next].focus({preventScroll: false});
    };

    const renderEntries = (
        items: readonly MenuDisplayEntry[],
        parentPath: readonly string[],
        parentMenu: readonly string[],
    ): ReactNode[] => items.map(item => {
        const path = [...parentPath, item.id];
        const key = pathKey(path);
        if (item.type === 'separator') return <div key={key} className="context-menu-separator" role="separator"/>;
        if (item.type === 'group') return <div key={key} role="group" aria-label={item.label}>
            {item.label && <div className="context-menu-group-label">{item.label}</div>}
            {renderEntries(item.items, path, parentMenu)}
        </div>;

        const hasSubmenu = item.type === 'submenu';
        const disabled = item.disabled || pendingKeys.has(key);
        const expanded = hasSubmenu && !disabled && isOpenPath(openPath, path);
        const select = (moveFocus: boolean) => {
            if (disabled) return;
            if (hasSubmenu) openSubmenu(path, moveFocus);
            else onSelect(path);
        };

        return <div key={key} ref={element => {
            if (element) itemRefs.current.set(key, element);
            else itemRefs.current.delete(key);
        }}
                    role="menuitem" tabIndex={-1} aria-disabled={disabled || undefined}
                    aria-haspopup={hasSubmenu ? 'menu' : undefined} aria-expanded={hasSubmenu ? expanded : undefined}
                    className={[
                        'context-menu-item',
                        hasSubmenu ? 'context-menu-item-has-children' : item.className,
                    ].filter(Boolean).join(' ')}
                    onClick={event => { event.stopPropagation(); select(false); }}
                    onMouseEnter={event => {
                        event.stopPropagation();
                        setOpenPath(hasSubmenu && !disabled ? path : parentMenu);
                    }}
                    onKeyDown={event => {
                        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                        if (event.key !== 'Enter' && event.key !== ' ' && !(hasSubmenu && event.key === 'ArrowRight')) return;
                        event.preventDefault();
                        event.stopPropagation();
                        select(true);
                    }}>
            <span className="context-menu-icon" aria-hidden="true">{item.icon}</span>
            <span className="context-menu-text">{item.label}</span>
            {!hasSubmenu && item.shortcut && <span className="context-menu-shortcut">{item.shortcut}</span>}
            {hasSubmenu && <span className="context-menu-submenu-arrow" aria-hidden="true">›</span>}
            {expanded && createPortal(
                <div ref={element => {
                    if (element) submenuRefs.current.set(key, element);
                    else submenuRefs.current.delete(key);
                }}
                     className={`context-menu-container context-menu-submenu ${className ?? ''}`}
                     data-context-menu-session={id} aria-label={item.label} role="menu" tabIndex={-1}
                     onKeyDown={event => navigate(event, path, parentMenu)}
                     onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}
                     style={{width: submenuWidth, zIndex: 10000}}>
                    {renderEntries(item.items, path, path)}
                </div>,
                document.body,
                key,
            )}
        </div>;
    });

    return createPortal(
        <div ref={root} className={`context-menu-container ${className ?? ''}`} aria-label={label}
             data-context-menu-session={id} role="menu" tabIndex={-1}
             onKeyDown={event => navigate(event)}
             onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }}
             style={{position: 'fixed', top: y, left: x, width, zIndex: 9999}}>
            {renderEntries(entries, rootPath, rootPath)}
        </div>,
        document.body,
    );
}
