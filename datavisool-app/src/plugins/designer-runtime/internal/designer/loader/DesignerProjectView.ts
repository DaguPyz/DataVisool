/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {
    DesignerComponentDataAccess, DesignerProjectInput, ProjectComponentDefinition, ProjectLoadBinding,
    ProjectLoadTarget, RemoteProjectComponent,
} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type {IProject} from '@datavisool/sdk/types';
import type {DesignerFontOption} from '@datavisool/sdk/host';
import type {DesignerProjectModel} from '@datavisool/sdk/plugin/contracts/designerModel';
import type {DesignerSceneNavigation} from '@datavisool/sdk/plugin/contracts/designerSession';
/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {DesignerMode, DesignerScene, IDesignerManager} from "@datavisool/sdk/types";
import DesignerManager from "@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts";
import {action, makeObservable, observable} from "mobx";
import type DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext.ts';

/** Applies loaded project data and component definitions to one designer session. */
export default class DesignerProjectView implements ProjectLoadTarget {
    constructor(
        public readonly mode: DesignerMode,
        public readonly runtimeContext: DesignerRuntimeContext,
        public readonly strategy?: ProjectLoadBinding,
        public readonly model?: DesignerProjectModel,
        public readonly navigation?: DesignerSceneNavigation<DesignerManager>,
    ) {
        this.designerManager = new DesignerManager(DesignerScene.DEFAULT, runtimeContext, model, navigation);
        makeObservable(this, {
            loaded: observable,
            setLoaded: action,
            release: action,
            setEditorFontNames: action,
        });
    }


    //设计器是否已加载完成
    public loaded: boolean = false;
    public onProjectActivated?: () => void;
    //字体列表
    public readonly fonts = observable.array<DesignerFontOption>([], {deep: false});
    //当前loader绑定的项目管理器
    public designerManager: DesignerManager;
    //项目基础信息
    public projectInfo: { id?: string, name?: string } = {};

    public setLoaded = (loaded: boolean) => this.loaded = loaded;

    public begin(): void {
        this.setLoaded(false);
        this.projectInfo = {};
    }

    public release(): void {
        this.setLoaded(false);
        this.fonts.splice(0, this.fonts.length);
    }

    public setEditorFontNames(names: readonly string[]): void {
        this.fonts.splice(0, this.fonts.length,
            {label: '默认字体', value: ''}, ...names.map(name => ({label: name, value: name})));
    }

    public registerBuiltinComponent(Definition: ProjectComponentDefinition): void {
        this.registerDefinition(Definition);
    }

    public registerRemoteComponent(Definition: ProjectComponentDefinition, resource: RemoteProjectComponent): void {
        this.registerDefinition(Definition, resource);
    }

    private registerDefinition(Definition: ProjectComponentDefinition, resource?: RemoteProjectComponent): void {
        const {registry} = this.runtimeContext;
        const existing = resource && Object.entries(registry.remoteComponents)
            .find(([key, remote]) => remote.id === resource.id && registry.definitions[key] instanceof Definition);
        const definition = existing ? registry.definitions[existing[0]] : new Definition();
        const compKey = existing?.[0] ?? (typeof definition?.getBaseInfo === 'function'
            ? definition.getBaseInfo()?.compKey
            : undefined);
        if (!definition || !compKey) {
            if (resource) throw new Error('组件缺少类型标识');
            return;
        }
        if (resource?.documentInfo && resource.documentInfo.componentType !== compKey)
            throw new Error('组件包声明类型与实际 Definition 不一致');
        if (registry.layerRenderers.has(compKey) || registry.hostedComponents.has(compKey))
            throw new Error(`Component key '${compKey}' is owned by a registered layer renderer.`);
        registry.registerProjectDefinition(compKey, definition, resource && {
            id: resource.id,
            script: existing?.[1].script ?? resource.url,
            documentInfo: resource.documentInfo ?? existing?.[1].documentInfo,
        });
    }

    public initializeRuntimeEnv(projectId: string, manager: DesignerManager, releasePassword?: DesignerProjectInput['releasePassword']): void {
        const editing = this.mode === DesignerMode.EDIT;
        window.DATAVISOOL_ENV = {
            ...window.DATAVISOOL_ENV,
            projectId,
            mode: this.mode,
            controllers: manager.layerManager.controllers,
            definitions: this.runtimeContext.registry.definitions,
            currentManager: manager,
            ...(editing ? {remoteScripts: this.runtimeContext.registry.remoteComponents, fonts: this.fonts, mainManger: manager} : {}),
            ...(releasePassword !== undefined ? {releasePassword} : {}),
        };
        this.onProjectActivated?.();
        this.setLoaded(true);
    }

    public async initDesignerManager(designerManager?: IDesignerManager) {
        if (!designerManager)
            throw new Error('未加载到项目数据...', designerManager);
        this.designerManager.init(designerManager, this.mode);
    }

    public async installProject(project: IProject, dataAccess: DesignerComponentDataAccess): Promise<void> {
        if (!this.strategy) throw new Error('项目缺少加载插件');
        this.projectInfo = {id: project.id, name: project.name};
        this.designerManager.projectLoading = {strategy: this.strategy, dataAccess};
        await this.initDesignerManager(project.data ? {...project.data, ...this.projectInfo} : {});
    }

    public activateProject(id: string, releasePassword: DesignerProjectInput['releasePassword']): void {
        this.initializeRuntimeEnv(id, this.designerManager, releasePassword);
    }

    public notifyLoaded(): void {
        this.designerManager.startBlueprintEffects();
    }

}
