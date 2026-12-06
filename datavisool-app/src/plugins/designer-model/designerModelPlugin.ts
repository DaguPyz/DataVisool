/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import type {Plugin} from '@datavisool/sdk/plugin';
import {designerModelKey, type DesignerComponentConfigs, type DesignerLayerLayout, type DesignerProjectModel, type DesignerSceneModel, type DesignerSceneSettings} from '@datavisool/sdk/plugin/contracts/designerModel';
import {cloneDeep} from 'lodash';
import {observable, runInAction} from 'mobx';
import {withLayerRenderOrder} from '@/shared/designer/buildLayerTree.ts';
import {loadBlueprintPages, normalizeBlueprintPage} from '@/shared/designer/blueprintPages.ts';
import {applyVariableDefinition} from '@/shared/designer/variableDefinitions.ts';

function freezeLayout<T>(value: T): T {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const child of Object.values(value)) freezeLayout(child);
    }
    return value;
}

const emptyLayout = freezeLayout<DesignerLayerLayout>({layers: {}});

interface ParentScene {
    readonly scene: DesignerSceneModel;
    detach(): void;
}

function createSceneModel(scenes: Set<DesignerSceneModel>, parents: Map<DesignerSceneModel, ParentScene>): DesignerSceneModel {
    const settings = observable.box<Partial<DesignerSceneSettings>>({}, {deep: false});
    const layout = observable.box<DesignerLayerLayout>(emptyLayout, {deep: false});
    const configs = observable.box<DesignerComponentConfigs>({}, {deep: false});
    const repeatedScenes = observable.map<string, DesignerSceneModel>([], {deep: false});
    const setConfigs = (next: DesignerComponentConfigs) => runInAction(() => configs.set(next));
    const unlink = (id: string) => {
        const previous = repeatedScenes.get(id);
        if (!previous) return;
        parents.delete(previous);
        repeatedScenes.delete(id);
    };
    const ensureOpen = () => {
        if (!scenes.has(scene)) throw new Error('场景编辑模型已关闭。');
    };
    const scene: DesignerSceneModel = {
        read: key => cloneDeep(settings.get()[key]),
        write(key, value) {
            ensureOpen();
            runInAction(() => settings.set({...settings.get(), [key]: cloneDeep(value)}));
        },
        readLayerLayout: () => layout.get(),
        replaceLayerLayout(value) {
            ensureOpen();
            const {layers, header, tail} = value;
            const ordered = withLayerRenderOrder(layers, header);
            runInAction(() => {
                for (const id of repeatedScenes.keys()) {
                    if (ordered[id]?.type !== 'LoopContainer') unlink(id);
                }
                layout.set(freezeLayout(cloneDeep({layers: ordered, header, tail})));
            });
        },
        readComponentConfig(id) {
            const config = Object.hasOwn(configs.get(), id) ? configs.get()[id] : undefined;
            if (!config) return;
            const repeated = repeatedScenes.get(id);
            return repeated
                ? {...cloneDeep(config), managerData: repeated.snapshot()}
                : cloneDeep(config);
        },
        rememberComponentConfig(id, config) {
            ensureOpen();
            if (Object.hasOwn(configs.get(), id) || !Object.hasOwn(layout.get().layers, id)) return;
            setConfigs({...configs.get(), [id]: cloneDeep(config)});
        },
        replaceComponentConfigs(data) {
            ensureOpen();
            setConfigs(cloneDeep(data));
        },
        removeComponentConfig(id) {
            ensureOpen();
            runInAction(() => {
                unlink(id);
                const next = {...configs.get()};
                delete next[id];
                configs.set(next);
            });
        },
        attachRepeatedScene(id, repeated) {
            ensureOpen();
            if (!scenes.has(repeated) || parents.has(repeated))
                throw new Error('循环画布必须属于同一项目且只有一个父场景。');
            for (let ancestor: DesignerSceneModel | undefined = scene; ancestor; ancestor = parents.get(ancestor)?.scene) {
                if (ancestor === repeated) throw new Error('循环画布不能引用自己的父场景。');
            }
            if (layout.get().layers[id]?.type !== 'LoopContainer')
                throw new Error('循环画布缺少对应的循环容器图层。');
            const detach = () => runInAction(() => {
                if (repeatedScenes.get(id) !== repeated) return;
                const saved = scene.readComponentConfig(id);
                unlink(id);
                if (saved) configs.set({...configs.get(), [id]: saved});
            });
            runInAction(() => {
                unlink(id);
                repeatedScenes.set(id, repeated);
                parents.set(repeated, {scene, detach});
            });
            return detach;
        },
        readLayerData() {
            const {layers, header, tail} = layout.get();
            const entries: [string, DesignerComponentConfigs[string]][] = [];
            for (const id of Object.keys(layers)) {
                const config = scene.readComponentConfig(id);
                if (config) entries.push([id, config]);
            }
            return {
                layerHeader: header, layerTail: tail, layerConfigs: cloneDeep(layers), elemConfigs: Object.fromEntries(entries),
            };
        },
        snapshot() {
            const {canvas, filter, themes, blueprints, variables} = cloneDeep(settings.get());
            return {
                canvasManager: canvas ?? {},
                themeManager: themes ?? undefined,
                layerManager: scene.readLayerData(),
                bluePrintManager: blueprints ?? [],
                globalFilterManger: {config: filter},
                globalVariableManager: variables ?? {globalVariables: {}},
            };
        },
        loadBlueprints(data) {
            const pages = loadBlueprintPages(data);
            scene.write('blueprints', pages);
            return cloneDeep(pages);
        },
        replaceBlueprints(data) {
            const pages = data.map(normalizeBlueprintPage);
            scene.write('blueprints', pages);
            return cloneDeep(pages);
        },
        loadVariables(data) {
            const previous = scene.read('variables')?.globalVariables;
            const definitions = Object.fromEntries(Object.values(data.globalVariables).map(item => {
                const {id, key, value, triggerSource, bindTarget = [], reRender = false} = item;
                return [id, {id, key, value, triggerSource, bindTarget, reRender}];
            }));
            const variables = {globalVariables: {...previous, ...definitions}};
            scene.write('variables', variables);
            return {globalVariables: definitions};
        },
        readVariable(id) {
            return cloneDeep(settings.get().variables?.globalVariables[id]);
        },
        saveVariable(data) {
            const globalVariables = scene.read('variables')?.globalVariables ?? {};
            const change = applyVariableDefinition(data, globalVariables);
            if (change.result === 'saved')
                scene.write('variables', {globalVariables: {...globalVariables, [change.variable.id]: change.variable}});
            return change;
        },
        removeVariable(id) {
            const globalVariables = scene.read('variables')?.globalVariables;
            if (!globalVariables || !Object.hasOwn(globalVariables, id)) return;
            delete globalVariables[id];
            scene.write('variables', {globalVariables});
        },
        setVariableBindings(bindings) {
            const globalVariables = scene.read('variables')?.globalVariables;
            if (!globalVariables) return;
            for (const [id, targets] of Object.entries(bindings)) {
                if (Object.hasOwn(globalVariables, id)) globalVariables[id].bindTarget = targets;
            }
            scene.write('variables', {globalVariables});
        },
        dispose() {
            if (!scenes.has(scene)) return;
            parents.get(scene)?.detach();
            scenes.delete(scene);
            runInAction(() => {
                for (const id of repeatedScenes.keys()) unlink(id);
                settings.set({});
                layout.set(emptyLayout);
                configs.set({});
            });
        },
    };
    scenes.add(scene);
    return scene;
}

export function createDesignerModelPlugin(): Plugin {
    return {
        id: 'designer-model',
        name: '设计器模型',
        description: '提供设计器的项目与图层数据模型。',
        logo: {type: 'icon', name: 'IconHierarchy'},
        category: 'service',
        version: '0.1.0',
        requires: [],
        provides: [designerModelKey],
        activate(context) {
            const projects = new Set<DesignerProjectModel>();
            let active = true;
            context.provide(designerModelKey, {
                createProject() {
                    if (!active) throw new Error('设计器编辑模型已停用。');
                    const scenes = new Set<DesignerSceneModel>();
                    const parents = new Map<DesignerSceneModel, ParentScene>();
                    const project: DesignerProjectModel = {
                        createScene() {
                            if (!projects.has(project)) throw new Error('项目编辑模型已关闭。');
                            return createSceneModel(scenes, parents);
                        },
                        dispose() {
                            if (!projects.delete(project)) return;
                            for (const scene of scenes) scene.dispose();
                        },
                    };
                    projects.add(project);
                    return project;
                },
            });
            context.onDispose(() => {
                active = false;
                for (const project of projects) project.dispose();
            });
        },
    };
}
