/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {createElement, forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type ComponentType} from 'react';
import {cloneDeep} from 'lodash';
import {ObjectUtil} from '@datavisool/sdk';
import type {DesignerControllerHost} from '@datavisool/sdk/core';
import type {
    DesignerReactComponentEffects, DesignerReactComponentInstance, DesignerReactController, DesignerReactMountProps,
} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';

type Config = DesignerReactMountProps['config'];
type EventHandlers = Record<string, (...args: unknown[]) => void>;

interface ViewHandle {
    updateConfig?(config: Config): void;
    setEventHandler?(handlers: EventHandlers): void;
    changeVisible?(visible: boolean): void;
    destroy?(): void;
}

/** Supply the shared operations on the view's own React ref. */
export function createDesignerReactView(View: ComponentType<any>) {
    return forwardRef<DesignerReactController, DesignerReactMountProps>(function CanvasView(mount, ref) {
        const {behavior} = mount;
        const view = useRef<ViewHandle>(null);
        const [initialConfig] = useState(() => behavior.normalizeConfig?.(mount.config) ?? mount.config);
        const [frame, setFrame] = useState(() => cloneDeep(initialConfig));
        const [instance] = useState(() => createDesignerReactInstance(
            mount, initialConfig, () => view.current, setFrame,
        ));

        useImperativeHandle(ref, () => instance.controller, [instance]);
        useLayoutEffect(() => () => instance.controller.destroy(), [instance]);

        return behavior.viewProps
            ? createElement(View, {...instance.viewProps, ref: view})
            : createElement(View, {config: frame, emit: instance.emit});
    });
}

/** Operations exposed by a React view, with drawing and the child ref supplied by that view. */
export function createDesignerReactInstance(
    mount: DesignerReactMountProps,
    initialConfig: Config,
    readView: () => ViewHandle | null,
    setFrame?: (config: Config) => void,
) {
    const {behavior, mode, eventIds, emit} = mount;
    let host: DesignerControllerHost | undefined;
    let effects: DesignerReactComponentEffects | undefined;
    let effectsStarted = false;
    let commitText: ((value: string) => boolean) | undefined;
    let eventsEnabled = false;
    let destroyed = false;

    const context: DesignerReactComponentInstance<Config, ViewHandle> = {
        get config() { return controller.config; },
        get view() { return readView(); },
        get container() { return controller.container; },
        mode,
        update: (patch, options) => controller.update(patch, options),
        changeData: (data, ...args) => controller.changeData(data, ...args),
        commitText: value => commitText?.(value) ?? false,
    };

    function render(patch: Partial<Config>) {
        const {config} = controller;
        if (!config) return;
        if (!behavior.viewProps) setFrame?.(cloneDeep(config));
        else {
            const view = readView();
            if (view) {
                if (behavior.updateView) behavior.updateView(view, config, patch, context);
                else view.updateConfig?.(config);
            }
        }
        effects?.rendered?.();
    }

    function dispatch(id: string, data: unknown) {
        if (eventsEnabled && !destroyed) emit(id, data);
    }

    const controller: DesignerReactController = {
        config: initialConfig,
        container: mount.container,
        bpExecutor: null,
        componentDataUpdater: null,
        startViewEffects() {
            if (destroyed || effectsStarted) return;
            effectsStarted = true;
            effects = behavior.createEffects?.(context);
            effects?.mounted?.();
        },
        getConfig() {
            if (controller.config && behavior.normalizeConfig)
                Object.assign(controller.config, behavior.normalizeConfig(controller.config));
            return controller.config;
        },
        update(patch, options) {
            if (!controller.config || destroyed) return;
            const config = ObjectUtil.merge(controller.config, patch);
            controller.config = behavior.normalizeConfig?.(config) ?? config;
            if (!options || options.reRender) render(patch);
        },
        updateTheme(theme) {
            if (!controller.config || !theme) return;
            const patch = behavior.getThemePatch?.(controller.config, theme);
            if (patch) controller.update(patch);
        },
        updateFilter(filter) {
            if (controller.config?.filter) controller.config.filter = filter;
            if (!controller.container) return;
            controller.container.style.filter = filter?.enable
                ? `blur(${filter.blur}px) brightness(${filter.brightness}) contrast(${filter.contrast}) opacity(${filter.opacity}) saturate(${filter.saturate}) hue-rotate(${filter.hueRotate}deg)`
                : 'none';
        },
        setVisible(visible) {
            if (!controller.container) return;
            if (behavior.visibility === 'view') readView()?.changeVisible?.(visible);
            else controller.container.style.visibility = visible ? 'visible' : 'hidden';
            effects?.visibilityChanged?.(visible);
        },
        changeData(data: unknown, ...args: unknown[]) {
            if (destroyed) return;
            if (typeof behavior.changesData === 'function') behavior.changesData(context, data, ...args);
            else if (behavior.changesData && controller.config) {
                if (controller.config.data) controller.config.data.value = data;
                render(controller.config);
            }
        },
        registerEvent() {
            eventsEnabled = true;
            const view = readView();
            if (!behavior.viewProps || !view) return;
            const handlers = Object.fromEntries((behavior.viewEvents ?? eventIds).map(id => [
                id, (...args: unknown[]) => {
                    const transform = behavior.eventPayloads?.[id];
                    dispatch(id, transform ? transform(...args) : controller.config);
                },
            ]));
            if (behavior.bindViewEvents) behavior.bindViewEvents(view, handlers);
            else view.setEventHandler?.(handlers);
        },
        setBaseTextContentAction(action) {
            if (behavior.editableText) commitText = action;
        },
        bindHost(nextHost) {
            if (host === nextHost) return;
            host?.dispose();
            host = nextHost;
        },
        createHostDataUpdater: (success, fail, options) => host?.createDataUpdater(success, fail, options) ?? null,
        loadComponentData: () => host?.loadComponentData(() => undefined),
        pauseRuntimeEffects: () => controller.componentDataUpdater?.pauseRuntimeEffects?.(),
        resumeRuntimeEffects: () => controller.componentDataUpdater?.resumeRuntimeEffects?.(),
        destroy() {
            if (destroyed) return;
            destroyed = true;
            const errors: unknown[] = [];
            for (const release of [
                () => effects?.dispose?.(),
                () => readView()?.destroy?.(),
                () => host?.dispose(),
                () => controller.componentDataUpdater?.destroy(),
            ]) {
                try { release(); } catch (error) { errors.push(error); }
            }
            effects = undefined;
            host = undefined;
            commitText = undefined;
            controller.componentDataUpdater = null;
            controller.bpExecutor = null;
            controller.config = null;
            controller.container = null;
            if (errors.length) throw new AggregateError(errors, 'Failed to release component resources.');
        },
    };

    const blueprint = behavior.blueprint;
    if (blueprint) {
        controller.runBlueprintAction = (id, value) => {
            const view = readView();
            if (!eventsEnabled || destroyed || !view || !controller.config) return;
            if (blueprint.ports(controller.config).actions.some(action => action.id === id))
                blueprint.run(view, id, value);
        };
    }

    return {
        controller,
        viewProps: typeof behavior.viewProps === 'function' ? behavior.viewProps(context, dispatch) : initialConfig,
        emit: (eventId: string, ...args: unknown[]) =>
            dispatch(eventId, args.length ? args[0] : controller.config),
    };
}
