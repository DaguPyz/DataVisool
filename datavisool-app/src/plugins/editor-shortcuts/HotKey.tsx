/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {observer} from 'mobx-react';
import hotkeys from 'hotkeys-js';
import {
    getShortcutDefinition,
    isKeyboardShortcutDefinition,
} from '@/plugins/editor-shortcuts/core/ShortcutRegistry.ts';
import {useShortcuts, useShortcutEffect} from './ShortcutContext.ts';
import {isCanvasToolShortcutTarget} from '@/shared/designer/CanvasToolContext.ts';
import {
    getShortcutBindingValueKey,
    getShortcutPlatform,
    getResolvedShortcutKeyToken,
    isEditableShortcutTarget,
    shortcutBindingToHotkeys,
} from '@/plugins/editor-shortcuts/core/HotKeyPlatform.ts';
import type {
    ShortcutActionId,
    ShortcutContext,
    ShortcutHandlerMap,
    ShortcutHandlerRegistration,
} from '@datavisool/sdk/plugin/contracts/editorShortcuts';

interface HotKeyProps {
    handlerMapping: ShortcutHandlerMap;
}

const resolveEffectiveTarget = (event: KeyboardEvent, rememberedTarget: EventTarget | null): HTMLElement | null => {
    const active = document.activeElement as HTMLElement | null;
    if (active?.tagName && !['body', 'html'].includes(active.tagName.toLowerCase()))
        return active;

    const pointerTarget = rememberedTarget as HTMLElement | null;
    if (pointerTarget?.tagName && pointerTarget.isConnected && !['body', 'html'].includes(pointerTarget.tagName.toLowerCase()))
        return pointerTarget;

    const path = event.composedPath?.();
    for (const target of path ?? []) {
        const element = target as HTMLElement;
        if (element?.tagName && !['body', 'html'].includes(element.tagName.toLowerCase()))
            return element;
    }

    const eventTarget = event.target as HTMLElement | null;
    return eventTarget?.tagName ? eventTarget : active || pointerTarget || null;
};

const matchesContexts = (
    contexts: readonly ShortcutContext[],
    target: HTMLElement | null,
    contextMenuOpen: boolean,
): boolean => {
    if (contexts.includes('designer'))
        return true;
    if (!target)
        return false;

    return contexts.some((context) => {
        if (context === 'layer-list')
            return Boolean(target.closest('.layer-items'));
        if (context === 'blueprint')
            return Boolean(target.closest('.blue-print-canvas'));
        if (context === 'canvas.tool')
            return !contextMenuOpen
                && isCanvasToolShortcutTarget(target);
        if (context === 'canvas' || context === 'canvas.selection' || context === 'canvas.drag')
            return Boolean(target.closest('.datavisool-ruler-content'));
        return false;
    });
};

interface ShortcutActionBindingProps {
    actionId: ShortcutActionId;
    registration?: ShortcutHandlerRegistration;
}

const ShortcutActionBinding = observer(({actionId, registration}: ShortcutActionBindingProps) => {
    const {store: shortcutStore, readCanvasInput} = useShortcuts();
    const definition = getShortcutDefinition(actionId);
    const handler = registration?.handler;
    const contexts = registration?.contexts ?? definition.contexts;
    const binding = shortcutStore.getBinding(actionId);
    const bindingValueKey = binding ? getShortcutBindingValueKey(binding) : 'disabled';

    useShortcutEffect(() => {
        if (!handler) return;
        const handlers = Array.isArray(handler) ? handler : [handler];
        const disposers = handlers.map((handler) => shortcutStore.registerHandler(actionId, handler));
        return () => disposers.forEach((dispose) => dispose());
    }, [actionId, handler]);

    useShortcutEffect(() => {
        if (!binding || !isKeyboardShortcutDefinition(definition))
            return undefined;

        const callback = (event: KeyboardEvent): boolean => {
            if (event.isComposing || (event.repeat && !definition.repeat))
                return true;

            const input = readCanvasInput();
            const effectiveTarget = resolveEffectiveTarget(event, input.pointerTarget);
            if (!definition.allowInInput && isEditableShortcutTarget(effectiveTarget))
                return true;
            if (!matchesContexts(contexts, effectiveTarget, input.contextMenuOpen))
                return true;
            const isActive = binding.trigger === 'hold'
                ? shortcutStore.isActiveWithExactModifiers(actionId, event)
                : shortcutStore.isActive(actionId, event);
            if (!isActive)
                return true;
            if (!shortcutStore.invokeHandlers(actionId, event))
                return true;
            return false;
        };

        if (binding.trigger === 'hold') {
            const onKeyDown = (event: KeyboardEvent) => {
                const bindingKeyToken = getResolvedShortcutKeyToken(binding.key, getShortcutPlatform());
                const eventKeyToken = getResolvedShortcutKeyToken({kind: 'code', code: event.code}, getShortcutPlatform());
                if (bindingKeyToken !== eventKeyToken)
                    return;
                if (event.repeat && !definition.repeat) {
                    const input = readCanvasInput();
                    const effectiveTarget = resolveEffectiveTarget(event, input.pointerTarget);
                    if (!isEditableShortcutTarget(effectiveTarget)
                        && matchesContexts(contexts, effectiveTarget, input.contextMenuOpen)
                        && shortcutStore.isActiveWithExactModifiers(actionId, event))
                        event.preventDefault();
                    return;
                }
                if (callback(event) === false)
                    event.preventDefault();
            };
            document.addEventListener('keydown', onKeyDown, true);
            return () => document.removeEventListener('keydown', onKeyDown, true);
        }

        const shortcut = shortcutBindingToHotkeys(binding, getShortcutPlatform());
        if (!shortcut)
            return undefined;

        hotkeys(shortcut, callback);
        return () => hotkeys.unbind(shortcut, callback);
    }, [actionId, binding, bindingValueKey, definition, contexts, readCanvasInput]);

    return null;
});

const HotKey = observer(({handlerMapping}: HotKeyProps) => {
    const {store: shortcutStore} = useShortcuts();
    useShortcutEffect(() => {
        const previousFilter = hotkeys.filter;
        const permissiveFilter = () => true;
        hotkeys.filter = permissiveFilter;
        const stopTracking = shortcutStore.startPressedStateTracking();
        return () => {
            stopTracking();
            if (hotkeys.filter === permissiveFilter)
                hotkeys.filter = previousFilter;
        };
    }, []);

    const actions = new Set([...(Object.keys(handlerMapping) as ShortcutActionId[]), ...shortcutStore.readRegisteredActions()]);
    return <>{[...actions].map(actionId => (
        <ShortcutActionBinding
            key={actionId}
            actionId={actionId}
            registration={handlerMapping[actionId]}
        />
    ))}</>;
});

export default HotKey;
