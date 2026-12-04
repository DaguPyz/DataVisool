/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {AbstractDesignerController, DesignerDefinition} from '@datavisool/sdk/core';
import type {
    DesignerHostedComponent, DesignerLayerRenderer, DesignerReactComponent,
} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {action, observable} from 'mobx';
import type {ComponentDocumentInfo} from '@/shared/components/ComponentDocumentationTypes.ts';
import type {ComponentBaseProps} from '@datavisool/sdk/types';
import {collectReactComponentDefinition, type ReactComponentDefinition} from '../../framework/core/collectReactComponentDefinition.ts';

export interface RuntimeRemoteComponent {
    id: string;
    script: string;
    documentInfo?: ComponentDocumentInfo;
}

interface RegisteredCanvasComponent {
    readonly definition: ReactComponentDefinition;
    readonly mounts: Set<() => void>;
}

/** Runtime-local definitions and metadata registered while this plugin activation is alive. */
export default class DesignerDefinitionRegistry {
    readonly definitions: Record<string, DesignerDefinition> = {};
    readonly layerRenderers = observable.map<string, DesignerLayerRenderer>(undefined, {deep: false});
    readonly hostedComponents = observable.map<string, DesignerHostedComponent>(undefined, {deep: false});
    readonly remoteComponents: Record<string, RuntimeRemoteComponent> = {};
    private readonly canvasComponents = observable.map<string, RegisteredCanvasComponent>(undefined, {deep: false});

    constructor(private readonly onDefinitionsChanged?: () => void) {}

    registerProjectDefinition(compKey: string, definition: DesignerDefinition, remote?: RuntimeRemoteComponent): void {
        // Keep the built-in type's precedence when a historical remote package has the same key.
        if (this.canvasComponents.has(compKey)) return;
        if (remote) this.remoteComponents[compKey] = remote;
        this.definitions[compKey] = definition;
        this.onDefinitionsChanged?.();
    }

    readComponentDefinition(compKey: string): DesignerDefinition | undefined {
        return this.canvasComponents.get(compKey)?.definition ?? this.definitions[compKey];
    }

    readReactDefinition(compKey: string): ReactComponentDefinition | undefined {
        return this.canvasComponents.get(compKey)?.definition;
    }

    trackCanvasComponentMount(compKey: string, definition: DesignerDefinition, dispose: () => void): (() => void) | undefined {
        const registration = this.canvasComponents.get(compKey);
        if (registration?.definition !== definition) return;
        registration.mounts.add(dispose);
        return () => { registration.mounts.delete(dispose); };
    }

    private registerDefinition<T extends {definition: DesignerDefinition}>(
        registrations: Map<string, T>, registration: T,
    ): () => void {
        const {definition} = registration;
        const {compKey} = definition.getBaseInfo();
        if (!compKey || Object.hasOwn(this.definitions, compKey))
            throw new Error(`Component '${compKey}' needs a unique component key.`);
        this.definitions[compKey] = definition;
        registrations.set(compKey, registration);
        this.onDefinitionsChanged?.();
        return action(() => {
            if (registrations.get(compKey) !== registration) return;
            if (this.definitions[compKey] === definition) delete this.definitions[compKey];
            registrations.delete(compKey);
            this.onDefinitionsChanged?.();
        });
    }

    registerLayerRenderer = action((renderer: DesignerLayerRenderer) =>
        this.registerDefinition(this.layerRenderers, {...renderer}));

    registerComponent = action(<C extends AbstractDesignerController>(component: DesignerHostedComponent<C>) =>
        this.registerDefinition(this.hostedComponents, {
            definition: component.definition,
            emitsLoaded: component.emitsLoaded,
            bindCanvas: (controller, host) => component.bindCanvas(controller as C, host),
        }));

    registerReactComponent = <C extends ComponentBaseProps, V>(component: DesignerReactComponent<C, V>) =>
        this.registerCanvasComponent(collectReactComponentDefinition(component));

    private registerCanvasComponent = action((definition: RegisteredCanvasComponent['definition']) => {
        const registration: RegisteredCanvasComponent = {definition, mounts: new Set()};
        const unregister = this.registerDefinition(this.canvasComponents, registration);
        let withdrawing: Promise<void> | undefined;
        const withdraw = async () => {
            unregister();
            for (const dispose of [...registration.mounts]) dispose();
            // Controller hosts unmount their React roots in a microtask after disposal.
            await Promise.resolve();
        };
        return () => withdrawing ??= withdraw();
    });

    clear = action((): void => {
        this.layerRenderers.clear();
        this.hostedComponents.clear();
        this.canvasComponents.clear();
        Object.keys(this.definitions).forEach(key => delete this.definitions[key]);
        Object.keys(this.remoteComponents).forEach(key => delete this.remoteComponents[key]);
    });
}
