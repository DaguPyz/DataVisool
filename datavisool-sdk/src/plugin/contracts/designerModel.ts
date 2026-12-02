/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {IBluePrintManager, ICanvasManager, IDesignerManager, IFilterConfigType, IGlobalVariable, IGlobalVariableManager, ILayerItem, ILayerManager, IThemeItem} from '../../types.js';
import type {DesignerBlueprintPage} from './designerBlueprint.js';
import type {DesignerVariableWriteResult} from './designerRuntime.js';
import {createServiceKey, type ServiceType} from '../../plugin.js';

export type DesignerVariableModelChange =
    | {result: 'saved'; variable: IGlobalVariable & {id: string; key: string}}
    | {result: Exclude<DesignerVariableWriteResult, 'saved' | 'inactive-scene'>};

export type DesignerComponentConfigs = NonNullable<ILayerManager['elemConfigs']>;

export interface DesignerSceneSettings {
    identity: {id: string | null; name: string | null};
    canvas: ICanvasManager;
    filter: IFilterConfigType;
    themes: IThemeItem[] | null;
    blueprints: DesignerBlueprintPage[];
    variables: IGlobalVariableManager;
}

export interface DesignerLayerLayout {
    readonly layers: Readonly<Record<string, ILayerItem>>;
    readonly header?: string;
    readonly tail?: string;
}

/** One editable scene's persisted data. Reads observe updates for rendering. */
export interface DesignerSceneModel {
    read<Key extends keyof DesignerSceneSettings>(key: Key): DesignerSceneSettings[Key] | undefined;
    write<Key extends keyof DesignerSceneSettings>(key: Key, value: DesignerSceneSettings[Key]): void;
    readLayerLayout(): DesignerLayerLayout;
    replaceLayerLayout(layout: DesignerLayerLayout): void;
    readComponentConfig(id: string): DesignerComponentConfigs[string] | undefined;
    rememberComponentConfig(id: string, config: DesignerComponentConfigs[string]): void;
    replaceComponentConfigs(configs: DesignerComponentConfigs): void;
    removeComponentConfig(id: string): void;
    attachRepeatedScene(id: string, scene: DesignerSceneModel): () => void;
    readLayerData(): ILayerManager;
    snapshot(): IDesignerManager;
    loadBlueprints(data: IBluePrintManager | IBluePrintManager[] | undefined): DesignerBlueprintPage[];
    replaceBlueprints(pages: readonly IBluePrintManager[]): DesignerBlueprintPage[];
    loadVariables(data: IGlobalVariableManager): IGlobalVariableManager;
    readVariable(id: string): IGlobalVariable | undefined;
    saveVariable(data: IGlobalVariable): DesignerVariableModelChange;
    removeVariable(id: string): void;
    setVariableBindings(bindings: Readonly<Record<string, string[]>>): void;
    dispose(): void;
}

export interface DesignerProjectModel {
    createScene(): DesignerSceneModel;
    dispose(): void;
}

export interface DesignerModelService {
    createProject(): DesignerProjectModel;
}

export const designerModelKey = createServiceKey<DesignerModelService>('designerModel');

declare module '../../plugin.js' {
    interface PluginServices {
        designerModel: ServiceType<typeof designerModelKey>;
    }
}
