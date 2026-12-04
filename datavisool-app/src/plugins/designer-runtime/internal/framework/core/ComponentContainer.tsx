/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import { Suspense, useEffect, useRef, useState } from "react";
import type {AbstractDesignerController, DesignerController, DesignerDefinition} from "@datavisool/sdk/core";
import DesignerManager from "@/plugins/designer-runtime/internal/designer/manager/DesignerManager.ts";
import { DesignerMode } from "@datavisool/sdk/types";
import { ILayerItem } from "@datavisool/sdk/types";
import {Loading} from "@datavisool/ui";
import { cloneDeep, isEqual } from "lodash";
import {observer} from 'mobx-react';
import DataUtil from "@/util/DataUtil.ts";
import RenderErrorBoundary from "@/util/RenderErrorBoundary.tsx";
import RenderFaultPanel from "@/util/RenderFaultPanel.tsx";
import { buildLayerTransformStyle } from "@/util/LayerTransformUtil.ts";
import {markComponentPending, markComponentReady} from "./ComponentLoadTracker.ts";
import {bindComponentControllerHost} from './ComponentControllerHost.ts';
import {mountReactComponent} from './mountReactComponent.ts';
import {createComponentCanvasHost} from './componentCanvasHost.ts';
import {shouldRetainLoopController} from '../../../editingWorkspace/loopControllerRetention.ts';

export interface ComponentContainerProps {
  index?: number; //组件索引(用于循环容器子组件渲染标识，非循环容器渲染时不用传递）
  layer: ILayerItem;
  triggerSource?: string; //渲染源，可能来自编辑模式，预览模式，或大屏引用组件
  designerManager: DesignerManager;
  runtimeActions?: {
    auxiliaryBorder?: boolean;
    enableEvent?: boolean;
    renameLayer(id: string, name: string): boolean;
    updateBaseTextContent(id: string, value: unknown): boolean;
  };
}

function buildInitConfig(definition: DesignerDefinition, layer: ILayerItem) {
    const config = cloneDeep(definition.getInitConfig()) as Record<string, any>;
    config.base = {
      ...(config.base ?? {}),
      id: layer.id!,
      name: config.base?.name ?? layer.name,
      type: config.base?.type ?? layer.type,
    };
    return config;
}

const ComponentContainer = observer((props: ComponentContainerProps) => {
  const { layer, triggerSource, designerManager, index, runtimeActions } = props;
  const layerManager = designerManager.layerManager!;
  const ref = useRef<HTMLDivElement | null>(null);
  const latestLayerRef = useRef(layer);
  latestLayerRef.current = layer;
  const latestRuntimeActionsRef = useRef(runtimeActions);
  latestRuntimeActionsRef.current = runtimeActions;
  const initializedRef = useRef(false);
  const [hasRenderError, setHasRenderError] = useState(false);
  const renderKey = layer.id ? layerManager.getRenderKey(layer.id) : undefined;
  const registry = designerManager.runtimeContext?.registry;
  const hostedComponent = registry?.hostedComponents.get(layer.type!);
  const reactDefinition = registry?.readReactDefinition(layer.type!);
  const componentDefine = hostedComponent?.definition ?? registry?.readComponentDefinition(layer.type!);
  const auxiliaryBorder = runtimeActions?.auxiliaryBorder ?? false;
  const enableEvent =
    window.DATAVISOOL_ENV.mode !== DesignerMode.EDIT || runtimeActions?.enableEvent === true;
  const editDisplay = !(window.DATAVISOOL_ENV.mode === DesignerMode.EDIT && layer.hide);
  const containerStyle = {
    width: layer.width,
    height: layer.height,
    transform: `translate(${layer.x!}px, ${layer.y!}px) rotate(${
      layer.rotate ?? 0
    }deg)`,
    visibility: editDisplay ? undefined : "hidden",
    position: "absolute",
    border: auxiliaryBorder ? "1px solid #65eafc" : "none",
  } as const;

  const isUsableConfig = (config: unknown): config is Record<string, any> => {
    return !!config && typeof config === "object" && !Array.isArray(config);
  };

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    setHasRenderError(false);
    let cancelled = false;
    const abort = new AbortController();
    let initializingController: DesignerController | null = null;
    let initializingConfig: any = null;
    let untrackCanvasComponentMount: (() => void) | undefined;
    const cleanupInitializingController = (
      controllerToCleanup = initializingController
    ) => {
      if (controllerToCleanup === initializingController) {
        untrackCanvasComponentMount?.();
        untrackCanvasComponentMount = undefined;
      }
      if (!controllerToCleanup) return;
      const { elemConfigs, controllers } = layerManager;
      const layerId = String(layer.id ?? '');
      const controllerKeys = [layerId, index == null ? undefined : `${layerId}_${index}`]
        .filter((key): key is string => !!key && controllers[key] === controllerToCleanup);
      // The runtime layer manager owns deletion and destruction. It removes the
      // controller mapping before React unmounts the old render generation. If
      // another controller replaced this entry, the detached controller may
      // still own a pending component mount, so use the manager's idempotent
      // disposer instead of inferring destruction from the missing map entry.
      if (controllerKeys.length === 0) {
        try {
          layerManager.destroyController(controllerToCleanup);
        } catch (destroyError) {
          console.error("component controller destroy failed", destroyError);
        }
        if (initializingController === controllerToCleanup) {
          initializingController = null;
          initializingConfig = null;
        }
        return;
      }
      const editable = layerManager.usesEditableLayout();
      const config = editable ? undefined : controllerToCleanup.getConfig?.() ?? initializingConfig;
      const releaseNestedView = (controllerToCleanup as DesignerController & {
        releaseViewForNestedEditing?: () => void;
      }).releaseViewForNestedEditing;
      if (typeof releaseNestedView === 'function' && shouldRetainLoopController(designerManager, layerId, controllerToCleanup)) {
        layerManager.retainNestedEditingController(controllerToCleanup);
        if (layerManager.layerConfigs[layerId] && isUsableConfig(config))
          elemConfigs![layerId] = cloneDeep(config);
        try { releaseNestedView.call(controllerToCleanup); }
        catch (releaseError) { console.error('loop container view release failed', releaseError); }
        if (initializingController === controllerToCleanup) {
          initializingController = null;
          initializingConfig = null;
        }
        return;
      }
      const hasOtherController = Object.entries(controllers).some(([key, controller]) =>
        controller !== controllerToCleanup
        && (key === layerId || controller?.config?.base?.id === layerId)
      );
      if (layerManager.layerConfigs[layerId] && !hasOtherController && isUsableConfig(config))
        elemConfigs![layerId] = cloneDeep(config);
      else if (!editable && !layerManager.layerConfigs[layerId] && !hasOtherController)
        delete elemConfigs![layerId];
      controllerKeys.forEach(key => { delete controllers[key]; });
      try {
        layerManager.destroyController(controllerToCleanup);
      } catch (destroyError) {
        console.error("component controller destroy failed", destroyError);
      }
      if (initializingController === controllerToCleanup) {
        initializingController = null;
        initializingConfig = null;
      }
    };
    const dispose = () => {
      cancelled = true;
      abort.abort();
      cleanupInitializingController();
    };
    const initializeComponent = async () => {
      const liveData = designerManager.projectLoading
        ? designerManager.projectLoading.strategy.componentData === 'live'
        : window.DATAVISOOL_ENV.mode !== DesignerMode.EDIT;
      //通过ref创建组件，并将组件实例存入Map中。后续通过Map匹配到具体实例，调用实例的对象方法进行组件的更新操作
      const { elemConfigs, controllers } = layerManager;
      const previousController = layer.id ? controllers[layer.id] : undefined;
      if (layer.id && previousController && layerManager.isNestedEditingController(previousController)) {
        if (!layerManager.usesEditableLayout()) {
          const saved = previousController.getConfig();
          if (isUsableConfig(saved)) elemConfigs![layer.id] = cloneDeep(saved);
        }
        Object.entries(controllers).forEach(([key, value]) => {
          if (value === previousController) delete controllers[key];
        });
        try { layerManager.releaseNestedEditingController(previousController); }
        catch (releaseError) { console.error('retained loop manager release failed', releaseError); }
      }
      if (!componentDefine || !layer.id) return;
      const id = layer.id;
      const instanceKey = index == null ? id : `${id}_${index}`;

      function bind(controller: DesignerController) {
        initializingController = controller;
        const editableController = controller as DesignerController & {
          setLayerRenameAction?: (action: (name: string) => boolean) => void;
          setBaseTextContentAction?: (action: (value: string) => boolean) => void;
        };
        if (latestRuntimeActionsRef.current) {
          editableController.setLayerRenameAction?.(name => controllers[instanceKey] === controller
            && Boolean(latestRuntimeActionsRef.current?.renameLayer(id, name)));
          editableController.setBaseTextContentAction?.(value => controllers[instanceKey] === controller
            && Boolean(latestRuntimeActionsRef.current?.updateBaseTextContent(id, value)));
        }
        controller.bpExecutor = designerManager.bpExecutor;
        controller.index = index;
        bindComponentControllerHost(controller, designerManager, !hostedComponent && !reactDefinition);
        markComponentPending(controller, {emitsLoaded: hostedComponent?.emitsLoaded});
        // Bind the instance before any component events can enter the blueprint.
        controllers[id] = controllers[instanceKey] = controller;
        layerManager.registerComponentControllerBinding(
          controller, id, renderKey ?? layerManager.getRenderKey(id), componentDefine!, designerManager.bpExecutor ?? null, index,
        );
      }

      untrackCanvasComponentMount = registry?.trackCanvasComponentMount(layer.type!, componentDefine, dispose);
      try {
        const Controller = componentDefine.getController?.();
        if (cancelled || (!reactDefinition && !Controller)) return;
        const persisted = layerManager.readComponentConfig(id);
        const previous = !layerManager.usesEditableLayout() && controllers[instanceKey]?.getConfig();
        const source = isUsableConfig(previous) ? cloneDeep(previous) : persisted;
        let config = isUsableConfig(source) ? source : buildInitConfig(componentDefine, latestLayerRef.current);
        layerManager.rememberMountedComponentConfig(id, config);
        if (index != null) config = cloneDeep(config);
        initializingConfig = config;

        const legacyController = !reactDefinition && Controller ? new Controller() as AbstractDesignerController : null;
        if (legacyController) {
          legacyController.config = config;
          bind(legacyController);
        }
        // 编辑模式下兼容旧项目的静态数据。
        if (!liveData && config.data?.staticData)
          config.data.value = await DataUtil.getStaticDataAsync(config.data.staticData);
        const container = ref.current;
        if (cancelled || !container) return;

        let controller: DesignerController;
        if (reactDefinition) {
          const mode = designerManager.mode;
          const instance = await mountReactComponent(reactDefinition, {
            container, config, mode,
            emit(eventId, data) {
              if (!cancelled && initializingController && controllers[instanceKey] === initializingController)
                designerManager.bpExecutor?.triggerComponentEvent(initializingController.config?.base?.id ?? '', eventId, data, index);
            },
          }, abort.signal);
          if (!instance || cancelled) return;
          bind(instance);
          instance.startViewEffects();
          const latest = layerManager.readComponentConfig(id);
          if (isUsableConfig(latest) && !isEqual(latest, persisted)) {
            instance.config = cloneDeep(latest);
            instance.update(instance.config);
          }
          controller = instance;
        } else if (legacyController) {
          hostedComponent?.bindCanvas(legacyController, createComponentCanvasHost(designerManager, legacyController));
          await legacyController.create(container, config, designerManager.bpExecutor, index);
          if (cancelled) return;
          controller = legacyController;
        } else return;

        controller.setVisible(!latestLayerRef.current.hide);
        if (window.DATAVISOOL_ENV.mode !== DesignerMode.EDIT) {
          registerProxy(id, controller);
          controller.registerEvent();
        }
        if (liveData) controller.loadComponentData();
        controller.updateFilter(controller.getConfig()?.filter);
        if (!layerManager.usesEditableLayout()) delete elemConfigs![id];
        markComponentReady(designerManager, controller);
      } catch (error) {
        if (!cancelled) {
          console.error("component container render failed", error);
          setHasRenderError(true);
        }
        dispose();
      }
    };
    void initializeComponent();
    return () => {
      initializedRef.current = false;
      dispose();
    };
  }, [componentDefine, designerManager, designerManager.bpExecutor, hostedComponent, index, layer.id, layer.type, layerManager, reactDefinition, registry, renderKey]);

  useEffect(() => {
    const id = layer.id ?? '';
    const instanceKey = index == null ? id : `${id}_${index}`;
    layerManager.controllers[instanceKey]?.setVisible?.(!layer.hide);
  }, [index, layer.id, layer.hide, layerManager, renderKey]);

  if (hasRenderError) {
    return (
      <div
        id={layer.id}
        data-type={layer.type}
        data-lock={layer.lock}
        data-hide={layer.hide}
        key={layer.id + ""}
        style={containerStyle}
        className={`datavisool-comp-item${triggerSource || ""}`}
      >
        <RenderFaultPanel message="组件渲染异常" detail="请检查配置后重试" />
      </div>
    );
  }

  return (
    <RenderErrorBoundary>
      <Suspense fallback={<Loading />}>
        <div
          id={layer.id}
          data-type={layer.type}
          data-lock={layer.lock}
          data-hide={layer.hide}
          key={layer.id + ""}
          style={containerStyle}
          className={`datavisool-comp-item${triggerSource || ""}`}
        >
          <div
            ref={ref}
            style={{
              ...buildLayerTransformStyle(layer.transform),
              width: "100%",
              height: "100%",
              pointerEvents: enableEvent ? "auto" : "none",
              position: "relative",
            }}
            data-layer-transform={layer.id}
          />
        </div>
      </Suspense>
    </RenderErrorBoundary>
  );
});

export default ComponentContainer;

const registerProxy = (
  compId: string,
  controller: DesignerController
) => {
  controller.changeData = new Proxy(controller.changeData, {
    apply(target, thisArg, argus) {
      controller.bpExecutor?.triggerComponentEvent(
        compId,
        "dataChange",
        argus[0],
        controller.index
      );
      return target.apply(thisArg, argus as any);
    },
  });
};
