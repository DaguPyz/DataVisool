/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {DesignerMode, type ComponentBaseProps} from '@datavisool/sdk/types';
import {createDesignerReactInstance} from '@/shared/designer/createDesignerReactView.tsx';
import {mountReactComponent} from '@/plugins/designer-runtime/internal/framework/core/mountReactComponent.ts';
import type {Plugin, PluginContext} from '@datavisool/sdk/plugin';
import {backendRequestKey} from '@datavisool/sdk/plugin/contracts/backendRequest';
import {dataSourcesKey} from '@datavisool/sdk/plugin/contracts/dataSources';
import {globalMessageKey} from '@datavisool/sdk/plugin/contracts/globalMessage';
import DesignerDefinitionRegistry from '@/plugins/designer-runtime/internal/designer/loader/DesignerDefinitionRegistry.ts';
import {fixtureGlobalMessage} from './globalMessageFixture.tsx';

const plugins = import.meta.glob<Record<string, () => Plugin>>('/src/plugins/components/*/plugin.ts', {eager: true});

export function registerBuiltinPlugin(id: string, registry: DesignerDefinitionRegistry): string {
    const [createPlugin] = Object.values(plugins[`/src/plugins/components/${id}/plugin.ts`]);
    const before = new Set(Object.keys(registry.definitions));
    void createPlugin().activate({
        get(key: string) {
            if (key === backendRequestKey) return {post: async () => null, upload: async () => null};
            if (key === globalMessageKey) return fixtureGlobalMessage;
            if (key === dataSourcesKey) return {ConfigForm: () => null};
            return registry;
        },
        onStop: () => undefined,
        onDispose: () => () => undefined,
    } as unknown as PluginContext);
    const key = Object.keys(registry.definitions).find(type => !before.has(type));
    if (!key) throw new Error(`Component plugin '${id}' did not register a new type`);
    return key;
}

export function builtinDefinition(id: string, registry = new DesignerDefinitionRegistry()) {
    const definition = registry.readReactDefinition(registerBuiltinPlugin(id, registry));
    if (!definition) throw new Error(`Component plugin '${id}' did not register a React view`);
    return definition;
}

/** A viewless fixture for exercising instance operations with a supplied child ref. */
export function builtinInstance(id: string) {
    const definition = builtinDefinition(id);
    let view: any = null;
    const fixture = createDesignerReactInstance({
        config: {}, container: document.createElement('div'),
        mode: DesignerMode.EDIT, eventIds: definition.eventIds, behavior: definition.behavior,
        emit(event, data) {
            fixture.controller.bpExecutor?.triggerComponentEvent(
                fixture.controller.config?.base?.id ?? '', event, data, fixture.controller.index,
            );
        },
    }, {}, () => view, () => {});
    return Object.assign(Object.defineProperty(fixture.controller, 'instance', {
        get: () => view,
        set: value => { view = value; },
    }), {viewProps: fixture.viewProps}) as typeof fixture.controller & {instance: any; viewProps: any};
}

export async function mountBuiltin(id: string, container: HTMLElement, config: ComponentBaseProps, options: {
    mode?: DesignerMode;
    signal?: AbortSignal;
    emit?: (id: string, data: unknown) => void;
} = {}) {
    return mountReactComponent(builtinDefinition(id), {
        container, config, mode: options.mode ?? DesignerMode.PREVIEW, emit: options.emit ?? (() => {}),
    }, options.signal ?? new AbortController().signal);
}
