/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {BPExecutor} from '../../core.js';
import type {DesignerMode, IBluePrintManager} from '../../types.js';
import type {DesignerBlueprintPage} from './designerBlueprint.js';
import type {BlueprintNodeRuntimeScene, DesignerBlueprintNodeRegistry} from './editorBlueprint.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

/** Operations on the owning canvas. The engine receives no canvas managers or controllers. */
export interface BlueprintRuntimeHost {
    isActive(): boolean;
    isEffectActive(): boolean;
    createNodeScene(isActive: () => boolean): BlueprintNodeRuntimeScene;
    runLayerAction(id: string, action: string, value: unknown, index?: number): void;
    writeVariable(id: string, value: unknown): void;
    beginComponentLoads(): void;
    areComponentsReady(): boolean;
    emitComponentLoads(): void;
    startVariableEffects(isEnabled: (id: string) => boolean, isActive: () => boolean): void;
}

export interface BlueprintRuntimeSession {
    readonly executor: BPExecutor;
    load(data: IBluePrintManager | IBluePrintManager[] | undefined, mode: DesignerMode): void;
    getData(): DesignerBlueprintPage[];
    replacePages(pages: readonly IBluePrintManager[]): void;
    start(): void;
    stop(): void;
    dispose(): void;
}

export interface BlueprintRuntimeService {
    prepareNodes(): Promise<DesignerBlueprintNodeRegistry>;
    createScene(host: BlueprintRuntimeHost): BlueprintRuntimeSession;
}

export const blueprintRuntimeKey = createServiceKey<BlueprintRuntimeService>('blueprintRuntime');

declare module '../../plugin.js' {
    interface PluginServices {
        blueprintRuntime: ServiceType<typeof blueprintRuntimeKey>;
    }
}
