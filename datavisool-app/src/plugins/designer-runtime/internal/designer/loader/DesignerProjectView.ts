/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {DesignerComponentDataAccess, DesignerProjectInput, ProjectLoadBinding, ProjectLoadOperation, ProjectLoadTarget} from '@datavisool/sdk/plugin/contracts/projectLoading';
import type {IProject} from '@datavisool/sdk/types';
import type {ComponentDocumentInfo} from "@/shared/components/ComponentDocumentationTypes.ts";
/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import AbstractDesignerDefinition from "@/framework/core/AbstractDesignerDefinition.ts";
import {ClazzTemplate} from "@datavisool/sdk/types";
import {DesignerMode, DesignerScene, IDesignerManager} from "@datavisool/sdk/types";
import {ISelectOption} from "@datavisool/ui";
import DesignerManager from "@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts";
import {action, makeObservable, observable} from "mobx";
import EventUtil from "@/plugins/designer-runtime/internal/designer/blueprint/util/EventUtil.ts";
import AssetUrlUtil from "@/util/AssetUrlUtil.ts";
import GroupLayerDefinition from '@/plugins/designer-runtime/internal/builtin/group-layer/GroupLayerDefinition.ts';
import LoopContainerDefinition from '@/plugins/designer-runtime/internal/builtin/loop-container/LoopContainerDefinition.ts';
import ScreenReferenceDefinition from '@/plugins/designer-runtime/internal/builtin/screen-reference/ScreenReferenceDefinition.ts';
import DesignerRuntimeContext from '@/plugins/designer-runtime/internal/DesignerRuntimeContext.ts';
import {clearRemoteComponentRegistration, serializeRemoteComponentRegistration} from '@/plugins/designer-runtime/internal/legacy-global/RemoteComponentRegistrationBridge.ts';

/** Adapts one design canvas to the project-loading plugin and owns its browser resources. */
export default class DesignerProjectView implements ProjectLoadTarget {
    private readonly operation?: ProjectLoadOperation;

    constructor(
        public readonly mode: DesignerMode,
        public readonly runtimeContext = new DesignerRuntimeContext(),
        public readonly strategy?: ProjectLoadBinding,
    ) {
        this.operation = strategy?.createLoad(this);
        this.designerManager = new DesignerManager(DesignerScene.DEFAULT, runtimeContext);
        makeObservable(this, {
            loaded: observable,
            setLoaded: action,
        });
    }


    //设计器是否已加载完成
    public loaded: boolean = false;
    //字体列表
    public fonts: ISelectOption[] = [];
    //当前loader绑定的项目管理器
    public designerManager: DesignerManager;
    //项目基础信息
    public projectInfo: { id?: string, name?: string } = {};

    private loadSignal?: AbortSignal;
    private readonly dynamicScriptTags = new Set<HTMLScriptElement>();
    private readonly remoteScriptCancelers = new Set<() => void>();
    private readonly remoteBaseUrlOwner = {};
    private readonly activeRemoteScriptIds = new Set<string>();
    private readonly registeredFonts = new Set<FontFace>();

    public setLoaded = (loaded: boolean) => this.loaded = loaded;

    public begin(signal: AbortSignal): void {
        this.loadSignal = signal;
        this.setLoaded(false);
        this.projectInfo = {};
    }

    public cancelLoad(): void {
        if (this.operation) this.operation.cancel();
        else this.release();
    }

    public release(): void {
        this.loadSignal = undefined;
        const errors: unknown[] = [];
        try { this.setLoaded(false); } catch (error) { errors.push(error); }
        [...this.remoteScriptCancelers].forEach(cancel => {
            try { cancel(); } catch (error) { errors.push(error); }
        });
        this.remoteScriptCancelers.clear();
        this.registeredFonts.forEach(font => {
            try { document.fonts.delete(font); } catch (error) { errors.push(error); }
        });
        this.registeredFonts.clear();
        this.dynamicScriptTags.forEach(tag => {
            try { tag.onload = null; } catch (error) { errors.push(error); }
            try { tag.onerror = null; } catch (error) { errors.push(error); }
            try { tag.remove(); } catch (error) { errors.push(error); }
        });
        this.dynamicScriptTags.clear();
        try { this.fonts.splice(0, this.fonts.length); } catch (error) { errors.push(error); }
        try { this.runtimeContext.releaseRemoteBaseUrls(this.remoteBaseUrlOwner); } catch (error) { errors.push(error); }
        if (errors.length) throw new AggregateError(errors, 'Failed to release individual designer load resources.');
    }

    public installRemoteComponent(url: string, documentInfo?: ComponentDocumentInfo) {
        return this.loadScript({id: this.getRemoteScriptId(url), url, documentInfo}, this.loadSignal);
    }

    /**
     * 加载脚本(服务器组件的脚本)
     * @param script
     */
    public loadScript = (script: { id: string; url: string; documentInfo?: ComponentDocumentInfo }, signal?: AbortSignal): Promise<null> => {
        return serializeRemoteComponentRegistration(token => signal?.aborted ? Promise.resolve(null) : this.loadScriptNow(script, signal, token));
    };

    private loadScriptNow = (script: { id: string; url: string; documentInfo?: ComponentDocumentInfo }, signal: AbortSignal | undefined, token: object): Promise<null> => {
        return new Promise((resolve, reject) => {
            let settled = false;
            const clearRemoteComponentTemp = () => {
                clearRemoteComponentRegistration(token);
            };

            if (!script?.url) {
                clearRemoteComponentTemp();
                return reject(new Error('Script URL is required.'));
            }
            if (signal?.aborted) return resolve(null);
            // 防止重复加载
            if (Array.from(document.querySelectorAll('script[data-id]'))
                .some((item) => item.getAttribute('data-id') === script.id))
                return resolve(null);

            clearRemoteComponentTemp();

            const scriptTag = document.createElement('script');
            const loadableUrl = AssetUrlUtil.toLoadableUrl(script.url);
            const entryFileName = this.getRemoteScriptEntryFileName(loadableUrl || script.url);
            const baseUrl = this.getRemoteScriptBaseUrl(loadableUrl);
            if (entryFileName && baseUrl) {
                this.runtimeContext.registerRemoteBaseUrl(this.remoteBaseUrlOwner, entryFileName, baseUrl);
            }

            scriptTag.src = loadableUrl;
            scriptTag.async = true;
            scriptTag.type = 'text/javascript';
            scriptTag.setAttribute('data-id', script.id);
            this.dynamicScriptTags.add(scriptTag);
            if (baseUrl) {
                scriptTag.setAttribute('data-datavisool-remote-base-url', baseUrl);
            }

            const rejectWithCleanup = (err: Error) => {
                if (settled) return;
                settled = true;
                const cleanupErrors: unknown[] = [];
                try { signal?.removeEventListener('abort', abortLoad); } catch (error) { cleanupErrors.push(error); }
                this.remoteScriptCancelers.delete(abortLoad);
                this.activeRemoteScriptIds.delete(script.id);
                this.dynamicScriptTags.delete(scriptTag);
                try { scriptTag.onload = null; } catch (error) { cleanupErrors.push(error); }
                try { scriptTag.onerror = null; } catch (error) { cleanupErrors.push(error); }
                try { scriptTag.remove(); } catch (error) { cleanupErrors.push(error); }
                try { clearRemoteComponentTemp(); } catch (error) { cleanupErrors.push(error); }
                reject(cleanupErrors.length ? new AggregateError([err, ...cleanupErrors], 'Remote component script cleanup failed.') : err);
            };
            const abortLoad = () => rejectWithCleanup(Object.assign(new Error('Remote component load aborted.'), {name: 'AbortError'}));
            this.remoteScriptCancelers.add(abortLoad);
            signal?.addEventListener('abort', abortLoad, {once: true});

            // 成功加载
            scriptTag.onload = () => {
                if (signal?.aborted) return abortLoad();
                try {
                    const Definition = window.__DATAVISOOL_REMOTE_COMPONENT_TEMP__ as ClazzTemplate<AbstractDesignerDefinition>;
                    clearRemoteComponentTemp();
                    this.activeRemoteScriptIds.delete(script.id);
                    if (!Definition)
                        return rejectWithCleanup(new Error('Remote component not found on window.'));

                    let componentKey = '';
                    this.initDefinition(Definition, (definition, initialBaseInfo) => {
                        const baseInfo = initialBaseInfo ?? definition.getBaseInfo();
                        if (script.documentInfo && script.documentInfo.componentType !== baseInfo.compKey)
                            throw new Error('组件包声明类型与实际 Definition 不一致');
                        if (!baseInfo.compKey) throw new Error('组件缺少类型标识');
                        componentKey = baseInfo.compKey;
                    });
                    if (!componentKey) throw new Error('组件缺少类型标识');
                    this.runtimeContext.registry.remoteComponents[componentKey] = {
                        id: script.id,
                        script: script.url,
                        documentInfo: script.documentInfo
                    };
                    signal?.removeEventListener('abort', abortLoad);
                    this.remoteScriptCancelers.delete(abortLoad);
                    settled = true;
                    resolve(null);
                } catch (err) {
                    console.error('Error initializing definition: ' + (err as Error).message);
                    rejectWithCleanup(new Error('Error initializing definition: ' + (err as Error).message));
                }
            };

            // 加载失败
            scriptTag.onerror = () => {
                console.warn(`Failed to load script: ${script.url}`)
                rejectWithCleanup(new Error('Failed to load script: ' + script.url));
            };

            this.activeRemoteScriptIds.add(script.id);
            document.body.appendChild(scriptTag);
        });
    };

    protected getRemoteScriptId = (url: string): string => {
        const normalized = AssetUrlUtil.toLoadableUrl(url).replace(/\\/g, "/").split("#")[0].split("?")[0];
        try {
            return new URL(normalized, document.baseURI).href;
        } catch {
            return normalized;
        }
    };

    private getRemoteScriptEntryFileName = (url: string): string => {
        const path = url.split("#")[0].split("?")[0];
        const decoded = AssetUrlUtil.isAssetLikeUrl(path) ? AssetUrlUtil.decodeAssetLikeUrl(path) : path;
        const normalized = decoded.replace(/\\/g, "/");
        return normalized.substring(normalized.lastIndexOf("/") + 1);
    };

    private getRemoteScriptBaseUrl = (url: string): string => {
        if (!url) return "";
        url = url.split("#")[0].split("?")[0];

        if (AssetUrlUtil.isAssetLikeUrl(url)) {
            const lower = url.toLowerCase();
            const encodedSlashIndex = Math.max(lower.lastIndexOf("%2f"), lower.lastIndexOf("%5c"));
            if (encodedSlashIndex >= 0)
                return url.slice(0, encodedSlashIndex + 3);
        }

        return url.lastIndexOf("/") >= 0 ? url.slice(0, url.lastIndexOf("/") + 1) : "";
    };


    public installFonts(fonts: readonly {name: string; url: string}[], listInEditor: boolean): void {
        if (listInEditor) this.fonts.push({label: "默认字体", value: ""});
        for (const {name, url} of fonts) {
            this.registerFont(name, url);
            if (listInEditor) this.fonts.push({label: name, value: name});
        }
    }

    protected registerFont(name: string, url: string, signal = this.loadSignal): void {
        const fontUrl = AssetUrlUtil.toLoadableUrl(url);
        const font = new FontFace(name, `url(${fontUrl})`);
        void font.load().then(loadedFont => {
            if (signal?.aborted) return;
            document.fonts.add(loadedFont);
            this.registeredFonts.add(loadedFont);
        }).catch(error => {
            if (!signal?.aborted) console.error(`加载字体 "${name}" 失败`, error);
        });
    }

    public appendDynamicScript(url: string): Promise<void> {
        const signal = this.loadSignal;
        return new Promise(resolve => {
            const tag = document.createElement('script');
            tag.src = AssetUrlUtil.toLoadableUrl(url);
            tag.async = true;

            const complete = () => {
                tag.onload = null;
                tag.onerror = null;
                signal?.removeEventListener('abort', remove);
                resolve();
            };
            const remove = () => {
                tag.remove();
                this.dynamicScriptTags.delete(tag);
                complete();
            };

            tag.onload = complete;
            tag.onerror = () => {
                console.error(`动态脚本加载失败: ${tag.src}`);
                remove();
            };
            signal?.addEventListener('abort', remove, {once: true});
            this.dynamicScriptTags.add(tag);
            document.body.appendChild(tag);
        });
    }

    /**
     * 初始化各组件的definition定义
     */
    public initDefinition = (Definition: ClazzTemplate<AbstractDesignerDefinition>, initAfter?: (ins: AbstractDesignerDefinition, baseInfo?: ReturnType<AbstractDesignerDefinition['getBaseInfo']>) => void) => {
        if (!Definition) return;
        const definition = new Definition();
        if (!definition) return;
        // Evaluate component metadata before publishing anything to the registry.
        const baseInfo = typeof definition.getBaseInfo === "function" ? definition.getBaseInfo() : undefined;
        const categorize = typeof definition.getCategorize === "function" ? definition.getCategorize() : null;
        const subCategorize = typeof definition.getSubCategorize === "function" ? definition.getSubCategorize() : null;
        initAfter?.(definition, baseInfo);
        const compKey = baseInfo?.compKey;
        if (compKey) this.runtimeContext.registry.definitions[compKey] = definition;
        //获取自定义分类
        if (categorize) {
            if (!categorize.icon)
                console.error("自定义组件的分类必须指定icon");
            else if (!this.runtimeContext.registry.categories.some(item => item.key === categorize.key))
                this.runtimeContext.registry.categories.push(categorize);
        }
        //获取自定义子类型
        if (subCategorize) {
            if (!subCategorize.parentKey)
                console.error("自定义组件的子类型必须指定parentKey");
            else if (!this.runtimeContext.registry.subCategories.some(item => item.key === subCategorize.key && item.parentKey === subCategorize.parentKey))
                this.runtimeContext.registry.subCategories.push(subCategorize);
        }
    }

    /**
     * 扫描集成的标准组件
     */
    public scanComponents(): void {
        const glob = import.meta.glob('/src/comps/**/*.ts', {eager: true}) as Record<string, any>;
        for (const key of Object.keys(glob)) {
            const Definition = glob[key]?.default;
            // eslint-disable-next-line no-prototype-builtins
            if (Definition && AbstractDesignerDefinition.isPrototypeOf(Definition)) {
                this.initDefinition(Definition);
            }
        }
        [GroupLayerDefinition, LoopContainerDefinition, ScreenReferenceDefinition].forEach(definition => this.initDefinition(definition));
    }

    /**
     * 准备已登记的蓝图节点控制器。
     */
    public async scanBPController(): Promise<void> {
        if (this.mode !== DesignerMode.EDIT)
            await this.runtimeContext.blueprintNodes.prepare();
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
        if (editing) this.runtimeContext.managerStore.resetManagerStack(manager, true, DesignerScene.DEFAULT);
        this.setLoaded(true);
    }

    /**
     * 触发组件加载完成事件、蓝图全局节点加载完成事件、蓝图定时器节点定时出发事件
     */
    public triggerGlobalEvent = (manager: DesignerManager) => {
        if (this.mode === DesignerMode.EDIT)
            return;
        EventUtil.triggerGlobalEvent(manager);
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
        this.triggerGlobalEvent(this.designerManager);
    }

    public async load(id: string, password?: string): Promise<void> {
        if (!this.operation) throw new Error('项目缺少加载插件');
        await this.operation.load(id, {password, referenced: false});
    }

    public async simpleLoad(id: string): Promise<void> {
        if (!this.operation) throw new Error('大屏引用缺少加载插件');
        await this.operation.load(id, {referenced: true});
    }
}
