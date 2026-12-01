/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import AbstractManager from "./core/AbstractManager.ts";
import CanvasManager from "../header/items/canvas/CanvasManager.ts";
import ThemeManager from "../header/items/theme/ThemeManager.ts";
import LayerManager from "./LayerManager.ts";
import GlobalVariableManager from "./GlobalVariableManager.ts";
import GlobalFilterManger from "./GlobalFilterManger.ts";
import {DesignerMode, DesignerScene, IDesignerManager} from "@datavisool/sdk/types";
import {ISelectOption} from "@datavisool/ui";
import {cloneDeep} from "lodash";
import {makeObservable, observable} from 'mobx';
import type DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext.ts';
import type {DesignerComponentDataAccess, ProjectLoadBinding} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type {DesignerProjectModel, DesignerSceneModel} from '@datavisool/sdk/plugin/contracts/designerModel';
import type {DesignerSceneNavigation} from '@datavisool/sdk/plugin/contracts/designerSession';
import type {BlueprintRuntimeSession} from '@datavisool/sdk/plugin/contracts/blueprintRuntime';
import {createBlueprintSceneHost} from '../../framework/core/createBlueprintSceneHost.ts';

/**
 * 整个设计器的所有数据初始化和数据聚合，统一通过该管理器进行分发和处理
 */
export default class DesignerManager extends AbstractManager<IDesignerManager> {
    readonly canvasIdentity = Object.freeze({});
    private runtimeGeneration = 0;
    private runtimeActive = true;
    private blueprint: BlueprintRuntimeSession;
    private model?: DesignerSceneModel;
    private readModel = () => this.model;
    public projectLoading?: {strategy: ProjectLoadBinding; dataAccess: DesignerComponentDataAccess};

    constructor(
        scene: DesignerScene,
        public readonly runtimeContext: DesignerRuntimeContext,
        public readonly projectModel?: DesignerProjectModel,
        public readonly navigation?: DesignerSceneNavigation<DesignerManager>,
    ) {
        super();
        this.scene = scene;
        this.model = this.createSceneModel();
        this.blueprint = runtimeContext.blueprintRuntime.createScene(createBlueprintSceneHost(this));
        runtimeContext.registerManager(this);
        makeObservable<this, 'localName'>(this, {localName: observable});
    }

    private localId: string | null = null;
    private localName: string | null = null;

    get id(): string | null { return this.model?.read('identity')?.id ?? this.localId; }
    set id(id: string | null) {
        if (this.model) this.model.write('identity', {id, name: this.name});
        else this.localId = id;
    }

    get name(): string | null { return this.model?.read('identity')?.name ?? this.localName; }
    set name(name: string | null) {
        if (this.model) this.model.write('identity', {id: this.id, name});
        else this.localName = name;
    }
    //场景
    public scene: DesignerScene | null = null;
    public mode = DesignerMode.EDIT;
    //画布管理器
    public canvasManager = new CanvasManager(this.readModel);
    //图层管理器
    public layerManager = new LayerManager(this.readModel);
    //主题管理器
    public themeManager = new ThemeManager(this.readModel);
    //蓝图管理器
    public readonly bluePrintManager: Pick<BlueprintRuntimeSession, 'getData' | 'replacePages'> = {
        getData: () => this.model?.read('blueprints') ?? this.blueprint.getData(),
        replacePages: pages => {
            if (!this.model) {
                this.blueprint.replacePages(pages);
                return;
            }
            const previous = this.model.read('blueprints');
            const next = this.model.replaceBlueprints(pages);
            try {
                this.blueprint.replacePages(next);
            } catch (error) {
                this.model.write('blueprints', previous ?? []);
                throw error;
            }
        },
    };
    //全局滤镜管理器
    public globalFilterManger = new GlobalFilterManger(this.readModel);
    //全局变量管理器
    public globalVariableManager = new GlobalVariableManager(this.readModel);
    // 循环容器共享其所属页面的变量作用域。
    public variableOwner?: DesignerManager;
    //蓝图事件执行器
    public get bpExecutor() { return this.blueprint.executor; }

    public startBlueprintEffects(): void {
        this.blueprint.start();
    }
    //字体列表
    public fonts: ISelectOption[] = [];
    //总计需要创建的组件数量
    public total: number = 0;

    public getRuntimeGeneration = (): number => this.runtimeGeneration;

    public isRuntimeActive = (generation = this.runtimeGeneration): boolean =>
        this.runtimeActive && generation === this.runtimeGeneration;

    public isRuntimeEffectActive = (generation = this.runtimeGeneration): boolean =>
        this.isRuntimeActive(generation) && !this.runtimeContext?.effectsPaused;

    public destroy = (): void => {
        if (!this.runtimeActive) return;
        this.runtimeActive = false;
        this.runtimeGeneration++;
        const errors: unknown[] = [];
        [
            () => this.blueprint.dispose(),
            () => this.canvasManager.destroy(),
            () => this.layerManager.destroy(),
            () => this.themeManager.destroy(),
            () => this.globalFilterManger.destroy(),
            () => this.globalVariableManager.destroy(),
            () => this.model?.dispose(),
        ].forEach(cleanup => {
            try { cleanup(); } catch (error) { errors.push(error); }
        });
        this.model = undefined;
        this.runtimeContext?.unregisterManager(this);
        this.projectLoading = undefined;
        if (errors.length) throw new AggregateError(errors, 'Failed to destroy designer manager resources.');
    }

    readSceneModel(): DesignerSceneModel | undefined {
        return this.model;
    }

    private createSceneModel(): DesignerSceneModel | undefined {
        const model = this.projectModel?.createScene();
        if (model) {
            model.write('canvas', this.canvasManager.getData());
            model.write('themes', this.themeManager.getData());
            model.write('filter', this.globalFilterManger.config);
        }
        return model;
    }

    public getData = (): IDesignerManager => {
        if (this.model) return this.model.snapshot();
        const data = {
            canvasManager: this.canvasManager.getData(),
            themeManager: this.themeManager.getData(),
            layerManager: this.layerManager.getData(),
            bluePrintManager: this.bluePrintManager.getData(),
            globalFilterManger: this.globalFilterManger.getData(),
            globalVariableManager: this.globalVariableManager.getData(),
        };
        return cloneDeep(data);
    }

    public init(data: IDesignerManager, mode: DesignerMode): void {
        this.blueprint.stop();
        if (!this.runtimeActive) {
            this.model = this.createSceneModel();
            this.blueprint = this.runtimeContext.blueprintRuntime.createScene(createBlueprintSceneHost(this));
            this.runtimeContext.registerManager(this);
        }
        this.runtimeActive = true;
        this.runtimeGeneration++;
        this.mode = mode;
        const clonedData = cloneDeep(data ?? {}) as IDesignerManager;
        clonedData.id && (this.id = clonedData.id);
        clonedData.name && (this.name = clonedData.name);
        clonedData.canvasManager && this.canvasManager.init(clonedData.canvasManager!);
        clonedData.themeManager && this.themeManager.init(clonedData.themeManager!);
        clonedData.layerManager && this.layerManager.init(clonedData.layerManager!);
        this.globalFilterManger.init(clonedData.globalFilterManger);
        clonedData.globalVariableManager && this.globalVariableManager.init(clonedData.globalVariableManager!);
        const blueprints = this.model ? this.model.loadBlueprints(clonedData.bluePrintManager) : clonedData.bluePrintManager;
        this.blueprint.load(blueprints, mode);
    }
}
