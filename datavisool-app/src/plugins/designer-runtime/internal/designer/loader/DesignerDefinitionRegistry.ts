/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {AbstractDesignerController, AbstractDesignerDefinition} from '@datavisool/sdk/core';
import type {DesignerHostedComponent, DesignerLayerRenderer} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {action, observable} from 'mobx';
import {createComponentCategories, createComponentSubCategories, type ICategorize} from './ComponentCategorize.ts';
import type {ComponentDocumentInfo} from '@/shared/components/ComponentDocumentationTypes.ts';

export interface RuntimeRemoteComponent {
    id: string;
    script: string;
    documentInfo?: ComponentDocumentInfo;
}

/** Runtime-local definitions and metadata registered while this plugin activation is alive. */
export default class DesignerDefinitionRegistry {
    readonly definitions: Record<string, AbstractDesignerDefinition> = {};
    readonly layerRenderers = observable.map<string, DesignerLayerRenderer>(undefined, {deep: false});
    readonly hostedComponents = observable.map<string, DesignerHostedComponent>(undefined, {deep: false});
    readonly remoteComponents: Record<string, RuntimeRemoteComponent> = {};
    readonly categories: ICategorize[] = createComponentCategories();
    readonly subCategories: ICategorize[] = createComponentSubCategories();

    private registerDefinition<T extends {definition: AbstractDesignerDefinition}>(
        registrations: Map<string, T>, registration: T,
    ): () => void {
        const {definition} = registration;
        const {compKey} = definition.getBaseInfo();
        if (!compKey || Object.hasOwn(this.definitions, compKey))
            throw new Error(`Layer renderer '${compKey}' needs a unique component key.`);
        this.definitions[compKey] = definition;
        registrations.set(compKey, registration);
        return action(() => {
            if (registrations.get(compKey) !== registration) return;
            if (this.definitions[compKey] === definition) delete this.definitions[compKey];
            registrations.delete(compKey);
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

    clear = action((): void => {
        this.layerRenderers.clear();
        this.hostedComponents.clear();
        Object.keys(this.definitions).forEach(key => delete this.definitions[key]);
        Object.keys(this.remoteComponents).forEach(key => delete this.remoteComponents[key]);
        this.categories.splice(0, this.categories.length, ...createComponentCategories());
        this.subCategories.splice(0, this.subCategories.length, ...createComponentSubCategories());
    });
}
