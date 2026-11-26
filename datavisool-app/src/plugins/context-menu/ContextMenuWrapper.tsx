/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {
    cloneElement, lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
    type HTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactElement, type RefAttributes,
} from 'react';
import {observer} from 'mobx-react';
import type {ContextMenuTrigger, ContextMenuWrapperProps} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {findMenuAction, resolveMenu} from './menuModel.ts';
import type {ActiveContextMenu, MenuCoordinator} from './menuCoordinator.ts';

const Popup = lazy(() => import('./ContextMenuPopup.tsx'));
const regionSelector = '[data-context-menu-region]';
const popupSelector = '[data-context-menu-session]';
const editableSelector = 'input, textarea, [contenteditable]:not([contenteditable="false"])';
const focusableSelector = 'button:not(:disabled), a[href], input, textarea, select, [tabindex]';

interface MenuSession<T> extends ActiveContextMenu {
    readonly trigger: ContextMenuTrigger;
    readonly context: T;
    readonly focus: HTMLElement;
}

type Props<T> = ContextMenuWrapperProps<T> & {
    readonly coordinator: MenuCoordinator;
    readonly reportError: (error: unknown) => void;
};

type TriggerElement = ReactElement<HTMLAttributes<HTMLElement> & RefAttributes<HTMLElement>> & {
    readonly ref?: RefAttributes<HTMLElement>['ref'];
};

const elementOf = (target: EventTarget | null) => target instanceof Element
    ? target : target instanceof Node ? target.parentElement : null;

function canUseRegion(region: HTMLElement): boolean {
    if (!region.isConnected || region.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    const dialogs = region.ownerDocument.querySelectorAll('[role="dialog"][aria-modal="true"]:not([hidden]):not([aria-hidden="true"])');
    const modal = dialogs[dialogs.length - 1];
    return !modal || modal.contains(region);
}

export const ContextMenuWrapper = observer(function ContextMenuWrapper<T>(props: Props<T>) {
    const {children, coordinator, label, className, width} = props;
    const triggerId = useId();
    const triggerRef = useRef<HTMLElement | null>(null);
    const latest = useRef(props);
    latest.current = props;
    const current = useRef<MenuSession<T>>();
    const mounted = useRef(false);
    const pending = useRef(new Set<string>());
    const [session, setSession] = useState<MenuSession<T>>();
    const [pendingKeys, setPendingKeys] = useState<ReadonlySet<string>>(new Set());
    const child = children as TriggerElement;
    const childRef = child.ref;
    const bindTrigger = useCallback((element: HTMLElement | null) => {
        triggerRef.current = element;
        if (typeof childRef === 'function') childRef(element);
        else if (childRef && typeof childRef === 'object') (childRef as {current: HTMLElement | null}).current = element;
    }, [childRef]);

    useLayoutEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            if (current.current) coordinator.release(current.current);
            current.current = undefined;
        };
    }, [coordinator]);

    const dismiss = (menu: MenuSession<T>, restoreFocus = false) => {
        if (current.current !== menu) return;
        current.current = undefined;
        coordinator.release(menu);
        setSession(undefined);
        if (restoreFocus) {
            const focus = canUseRegion(menu.focus) ? menu.focus : menu.trigger.region;
            if (canUseRegion(focus)) focus.focus({preventScroll: true});
        }
    };

    useEffect(() => {
        if (!session) return;
        const {region} = session.trigger;
        const ownerDocument = region.ownerDocument;
        const ownerWindow = ownerDocument.defaultView;
        const close = session.close;
        const ownPopup = (target: EventTarget | null) =>
            elementOf(target)?.closest(popupSelector)?.getAttribute('data-context-menu-session') === triggerId;
        const onPointer = (event: PointerEvent) => { if (!ownPopup(event.target)) close(); };
        const onContext = (event: Event) => {
            if (!ownPopup(event.target) && !region.contains(elementOf(event.target))) close();
        };
        const onScroll = (event: Event) => {
            if (event.target === ownerDocument || event.target instanceof Element && event.target.contains(region)) close();
        };
        const onVisibility = () => { if (ownerDocument.hidden) close(); };
        const observer = new MutationObserver(() => { if (!canUseRegion(region)) close(); });
        observer.observe(ownerDocument.body, {
            subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'inert', 'aria-modal', 'aria-hidden'],
        });
        ownerDocument.addEventListener('pointerdown', onPointer, true);
        ownerDocument.addEventListener('contextmenu', onContext, true);
        ownerDocument.addEventListener('scroll', onScroll, true);
        ownerDocument.addEventListener('visibilitychange', onVisibility);
        ownerWindow?.addEventListener('blur', close);
        ownerWindow?.addEventListener('resize', close);
        return () => {
            observer.disconnect();
            ownerDocument.removeEventListener('pointerdown', onPointer, true);
            ownerDocument.removeEventListener('contextmenu', onContext, true);
            ownerDocument.removeEventListener('scroll', onScroll, true);
            ownerDocument.removeEventListener('visibilitychange', onVisibility);
            ownerWindow?.removeEventListener('blur', close);
            ownerWindow?.removeEventListener('resize', close);
        };
    }, [session, triggerId]);

    const enabled = (region: HTMLElement) => {
        const {disabled, mode} = latest.current;
        return mounted.current && triggerRef.current === region && coordinator.isAccepting()
            && !disabled && mode !== 'native' && canUseRegion(region);
    };
    const allowed = ({target, region}: ContextMenuTrigger) =>
        enabled(region) && target.closest(regionSelector) === region && !target.closest(popupSelector)
        && (latest.current.mode === 'custom' || !target.closest(editableSelector));

    const open = (event: ContextMenuTrigger) => {
        if (!allowed(event)) return false;
        const {items, context, resolveContext, scope} = latest.current;
        const targetContext = resolveContext ? resolveContext(event) : context;
        if (resolveContext && targetContext === undefined) return false;
        const resolvedContext = targetContext as T;
        if (!resolveMenu(items, resolvedContext).length) return false;

        const focus = event.target.closest<HTMLElement>(focusableSelector);
        const menu: MenuSession<T> = {
            scope, trigger: event, context: resolvedContext,
            focus: focus && event.region.contains(focus) ? focus : event.region,
            close: () => dismiss(menu),
        };
        if (!coordinator.activate(menu)) return false;
        current.current = menu;
        setSession(menu);
        return true;
    };

    const onContextMenu = (event: MouseEvent<HTMLElement>) => {
        child.props.onContextMenu?.(event);
        event.stopPropagation();
        const target = elementOf(event.target);
        if (!target || event.defaultPrevented) return;
        const request: ContextMenuTrigger = {
            target, region: event.currentTarget, source: 'pointer', position: [event.clientX, event.clientY],
        };
        if (allowed(request)) {
            const showMenu = () => open(request);
            if (latest.current.deferPointerOpen?.(showMenu) || showMenu()) {
                event.preventDefault();
                return;
            }
        }
        coordinator.closeAll();
    };

    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        child.props.onKeyDown?.(event);
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
        event.stopPropagation();
        const target = elementOf(event.target) ?? event.currentTarget;
        const rect = target.getBoundingClientRect();
        if (open({target, region: event.currentTarget, source: 'keyboard', position: [rect.left + 4, rect.bottom]}))
            event.preventDefault();
        else coordinator.closeAll();
    };

    const execute = async (menu: MenuSession<T>, path: readonly string[]) => {
        const key = JSON.stringify(path);
        if (current.current !== menu || pending.current.has(key) || !enabled(menu.trigger.region)) return;
        const action = findMenuAction(resolveMenu(latest.current.items, menu.context), path);
        if (!action) return;
        pending.current.add(key);
        setPendingKeys(new Set(pending.current));
        dismiss(menu, action.restoreFocus !== false);
        try { await action.onSelect(menu.context); }
        catch (error) {
            if (mounted.current && coordinator.isAccepting()) (latest.current.onActionError ?? props.reportError)(error);
        } finally {
            pending.current.delete(key);
            if (mounted.current) setPendingKeys(new Set(pending.current));
        }
    };

    const entries = session && !props.disabled && props.mode !== 'native' && session.scope === props.scope
        ? resolveMenu(props.items, session.context) : [];
    useLayoutEffect(() => {
        if (session && !entries.length) session.close();
    }, [session, entries.length]);

    return <>
        {cloneElement(child, {
            ref: bindTrigger,
            'data-context-menu-region': triggerId,
            tabIndex: child.props.tabIndex ?? (props.disabled || props.mode === 'native' ? undefined : 0),
            onContextMenu,
            onKeyDown,
        } as TriggerElement['props'])}
        {session && entries.length > 0 && <Suspense fallback={null}>
            <Popup anchor={session} position={session.trigger.position} label={label} className={className} width={width}
                   id={triggerId} entries={entries} pendingKeys={pendingKeys} onSelect={path => void execute(session, path)}
                   onDismiss={restore => dismiss(session, restore)}/>
        </Suspense>}
    </>;
});
