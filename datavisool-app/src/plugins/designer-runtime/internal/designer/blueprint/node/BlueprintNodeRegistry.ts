/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {flushSync} from 'react-dom';
import {AnchorPointType, type NodeInfoType} from '@datavisool/sdk/types';
import type {
    BlueprintNodeContribution,
    BlueprintNodeRegistrationService,
    BlueprintNodeRuntimeController,
    DesignerBlueprintNodeDefinition,
    DesignerBlueprintNodeMetadataContext,
    DesignerBlueprintNodeRegistry,
    EditorBlueprintNodeController,
} from '@datavisool/sdk/plugin/contracts/editorBlueprint';
import type {RuntimeBlueprintNodeController} from '../IBPTyps.ts';
import {createBlueprintNodeScene} from '../createBlueprintNodeScene.ts';
import {isBlueprintNodeEnabled} from '../util/BPNodeEnableUtil.ts';
import BPGlobalVariableNodeController from './core/impl/global-variable/BPGlobalVariableNodeController.ts';
import BPLayerNodeController from './core/impl/layer/BPLayerNodeController.ts';

const builtInControllers = new Map<string, new (
    config?: NodeInfoType,
    metadata?: DesignerBlueprintNodeMetadataContext,
) => EditorBlueprintNodeController & RuntimeBlueprintNodeController>([
    ['BPGlobalVariableNode', BPGlobalVariableNodeController],
    ['BPLayerNode', BPLayerNodeController],
]);

const emptyDefinitions: readonly DesignerBlueprintNodeDefinition[] = Object.freeze([]);

interface Registration {
    readonly contribution: BlueprintNodeContribution;
    readonly definition: DesignerBlueprintNodeDefinition;
    readonly cleanups: Set<() => void>;
    load?: Promise<void>;
    create?: (config?: NodeInfoType) => BlueprintNodeRuntimeController;
}

function abortError(): Error {
    return Object.assign(new Error('The blueprint node is no longer available'), {name: 'AbortError'});
}

/** An activation owns node registration and the lifetime of its editing and running controllers. */
export class BlueprintNodeRegistry implements DesignerBlueprintNodeRegistry, BlueprintNodeRegistrationService {
    private active = true;
    private readonly registeredNodes = new Map<string, Registration>();
    private readonly listeners = new Set<() => void>();
    private readonly builtIns = new Map<string, DesignerBlueprintNodeDefinition>(
        [...builtInControllers].map(([type, Controller]) => [type, Object.freeze({
            type,
            createController: (config?: NodeInfoType, metadata?: DesignerBlueprintNodeMetadataContext) => {
                if (!this.active || (metadata && !metadata.isActive())) throw abortError();
                return new Controller(config, metadata);
            },
        })]),
    );
    private snapshot: readonly DesignerBlueprintNodeDefinition[] = Object.freeze([...this.builtIns.values()]);

    get = (type: string): DesignerBlueprintNodeDefinition | undefined => {
        if (!this.active) return;
        const registered = this.registeredNodes.get(type);
        return registered?.create ? registered.definition : this.builtIns.get(type);
    };

    list = (): readonly DesignerBlueprintNodeDefinition[] => this.snapshot;

    subscribe = (listener: () => void): (() => void) => {
        if (!this.active) return () => {};
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };

    private readonly editorRegistry: DesignerBlueprintNodeRegistry = Object.freeze({
        get: this.get, list: this.list, subscribe: this.subscribe,
    });

    register(contribution: BlueprintNodeContribution): () => void {
        if (!this.active) throw abortError();
        const {type, editor} = contribution;
        if (this.builtIns.has(type) || this.registeredNodes.has(type))
            throw new Error(`Blueprint node type '${type}' is already registered.`);
        const definition: DesignerBlueprintNodeDefinition = Object.freeze({
            type,
            editor,
            createController: (config?: NodeInfoType, metadata?: DesignerBlueprintNodeMetadataContext): EditorBlueprintNodeController => {
                if (metadata && !metadata.isActive()) throw abortError();
                const {controller, isCurrent, destroy} = this.instantiate(registration, config);
                return {
                    getConfig: () => isCurrent() ? controller.getConfig() : null,
                    getNodeInfo: id => isCurrent() ? controller.getNodeInfo(id) : null,
                    update(patch, options) { if (isCurrent()) controller.update(patch, options); },
                    subscribe: listener => isCurrent() ? controller.subscribe(listener) : () => {},
                    destroy,
                };
            },
        });
        const registration: Registration = {contribution, definition, cleanups: new Set()};
        this.registeredNodes.set(type, registration);
        return () => this.unregister(registration);
    }

    async prepare(): Promise<DesignerBlueprintNodeRegistry> {
        if (!this.active) throw abortError();
        await Promise.all([...this.registeredNodes.values()].map(registration => this.load(registration)));
        if (!this.active) throw abortError();
        return this.editorRegistry;
    }

    createRuntimeController = (type: string, config?: NodeInfoType): RuntimeBlueprintNodeController | undefined => {
        if (!this.active) return;
        const BuiltIn = builtInControllers.get(type);
        if (BuiltIn) return new BuiltIn(config);
        const registration = this.registeredNodes.get(type);
        if (!registration?.create) return;
        const {controller, isCurrent, destroy} = this.instantiate(registration, config);
        const start = controller.start?.bind(controller);
        return {
            isEnabled: () => isCurrent() && isBlueprintNodeEnabled(controller.getConfig()),
            execute({task, designerManager, nodeId, apId, anchorType}, value) {
                const isActive = () => isCurrent() && task.isActiveFor(designerManager);
                if (!isActive()) return;
                controller.execute({
                    anchorId: apId,
                    anchorType,
                    isActive,
                    scene: createBlueprintNodeScene(designerManager, isActive),
                    emit(output, params) {
                        if (isActive()) task.run(`${nodeId}:${output}:${AnchorPointType.OUTPUT}`, task, designerManager, params);
                    },
                }, value);
            },
            start: start && (owner => {
                const isActive = () => isCurrent() && owner.isActive();
                if (!isActive()) return;
                start({
                    isActive,
                    isCurrent: () => isCurrent() && owner.isCurrent(),
                    emit(output, value) { if (isActive()) owner.emit(output, value); },
                });
            }),
            stop: controller.stop && (() => { if (isCurrent()) controller.stop?.(); }),
            destroy,
        };
    };

    dispose(): void {
        if (!this.active) return;
        this.active = false;
        const errors: unknown[] = [];
        for (const registration of [...this.registeredNodes.values()].reverse()) {
            try { this.unregister(registration); } catch (error) { errors.push(error); }
        }
        this.listeners.clear();
        this.snapshot = emptyDefinitions;
        if (errors.length) throw new AggregateError(errors, 'Failed to dispose blueprint node registrations.');
    }

    private isRegistered(registration: Registration): boolean {
        return this.registeredNodes.get(registration.definition.type) === registration;
    }

    private load(registration: Registration): Promise<void> {
        registration.load ??= Promise.resolve().then(() => registration.contribution.loadController()).then(create => {
            if (!this.active || !this.isRegistered(registration)) return;
            registration.create = create;
            this.publish();
        }).catch(error => {
            registration.load = undefined;
            if (this.active && this.isRegistered(registration)) throw error;
        });
        return registration.load;
    }

    private instantiate(registration: Registration, config?: NodeInfoType) {
        if (!this.active || !this.isRegistered(registration) || !registration.create) throw abortError();
        const controller = registration.create(config);
        let destroyed = false;
        const destroy = () => {
            if (destroyed) return;
            destroyed = true;
            registration.cleanups.delete(destroy);
            controller.destroy();
        };
        registration.cleanups.add(destroy);
        return {
            controller,
            isCurrent: () => !destroyed && this.active && this.isRegistered(registration),
            destroy,
        };
    }

    private unregister(registration: Registration): void {
        if (!this.isRegistered(registration)) return;
        this.registeredNodes.delete(registration.definition.type);
        const errors: unknown[] = [];
        try {
            // Remove the configuration views before disposing any controllers they still hold.
            if (this.listeners.size) flushSync(() => this.publish());
            else this.publish();
        } catch (error) { errors.push(error); }
        for (const destroy of [...registration.cleanups].reverse()) {
            try { destroy(); } catch (error) { errors.push(error); }
        }
        if (errors.length) throw new AggregateError(errors, `Failed to dispose blueprint node '${registration.definition.type}'.`);
    }

    private publish(): void {
        this.snapshot = this.active ? Object.freeze([
            ...this.builtIns.values(),
            ...[...this.registeredNodes.values()].filter(node => node.create).map(node => node.definition),
        ]) : emptyDefinitions;
        for (const listener of [...this.listeners]) listener();
    }
}
