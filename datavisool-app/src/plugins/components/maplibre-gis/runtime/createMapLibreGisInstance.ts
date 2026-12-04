/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import type {ComponentDataUpdater} from '@datavisool/sdk/core';
import type {DesignerReactMountProps} from '@datavisool/sdk/plugin/contracts/designerLayerRenderers';
import {DesignerMode, type StructuredLayerConfig, type StructuredSourceConfig} from '@datavisool/sdk/types';
import type {GeoJSONSource, Map as MapLibreMap, SourceSpecification} from 'maplibre-gl';
import {createDesignerReactInstance} from '@/shared/designer/createDesignerReactView.tsx';
import type {MapLibreGisComponentProps, MapLibreGisComponentRef} from '../MapLibreGisComponent.tsx';
import {
    buildMapLibreSourceSpec,
    emptyFeatureCollection,
    normalizeGeoJson,
    normalizeStructuredSources
} from "../source/SourceTools.ts";
import {
    applyCamera,
    applyCameraConstraints,
    applyInteraction,
    applyLight,
    applyProjection,
    applySky,
    resolveBaseStyle
} from "./MapLibreGisMapRuntime.ts";
import { buildLayer } from "../layer/LayerTools.ts";

type SourceUpdater = {
    sourceId: string;
    updater: ComponentDataUpdater;
};

export type MapLibreGisInstance = ReturnType<typeof createMapLibreGisInstance>;

export function createMapLibreGisInstance(
    mount: DesignerReactMountProps,
    readView: () => MapLibreGisComponentRef | null,
) {
    // The editor applies map-side changes through the methods below after updating the saved configuration.
    const {controller, emit} = createDesignerReactInstance(mount, mount.config, readView);
    const {destroy: destroyInstance, registerEvent: enableEvents} = controller;
    let sourceUpdaters: SourceUpdater[] = [];
    let layerErrDom: HTMLElement | null = null;
    let managedLayerIds: string[] = [];
    let managedSourceIds: string[] = [];
    let managedKey = '';
    let baseStyleKey = '';
    let pendingLayersMap: MapLibreMap | null = null;
    let destroyed = false;

    function destroy() {
        if (destroyed) return;
        destroyed = true;
        const errors: unknown[] = [];
        const updaters = new Set(sourceUpdaters.map(item => item.updater));
        sourceUpdaters = [];
        updaters.forEach(updater => {
            try { updater.destroy(); } catch (error) { errors.push(error); }
        });
        try { layerErrDom?.remove(); } catch (error) { errors.push(error); }
        layerErrDom = null;
        pendingLayersMap = null;
        try { destroyInstance(); } catch (error) { errors.push(error); }
        if (errors.length) throw new AggregateError(errors, 'Failed to release MapLibre component resources.');
    }

    function pauseRuntimeEffects() {
        sourceUpdaters.forEach(item => item.updater.pauseRuntimeEffects?.());
    }

    function resumeRuntimeEffects() {
        sourceUpdaters.forEach(item => item.updater.resumeRuntimeEffects?.());
    }

    function getMap() {
        return destroyed ? null : readView()?.getMap() ?? null;
    }

    function refreshMap() {
        if (!destroyed) readView()?.recreateMap(controller.config ?? undefined);
    }

    function registerEvent() {
        if (destroyed) return;
        enableEvents();
        readView()?.setEventHandler({
            loaded: () => {
                applyConfigToMap(true);
                refreshLayersAndData(true);
                emit('loaded');
            },
            styleLoaded: () => {
                applyStyleDependentConfigToMap();
                refreshLayersAndData(true);
            },
            click: payload => emit('click', payload),
            featureClick: payload => emit('featureClick', payload),
            moveEnd: payload => emit('moveEnd', payload),
            zoomEnd: payload => emit('zoomEnd', payload),
        });
        applyConfigToMap(true);
    }

    /**
     * 从当前 map 读取 projection（若运行时支持）。
     */
    function readCurrentProjection(): any | null {
        const map = getMap();
        if (!map)
            return null;
        try {
            return map.getProjection();
        } catch (e) {
            console.error('[MapLibreGis] readCurrentProjection failed', e);
            return null;
        }
    }

    function changeData(data: any): void {
        const map = getMap();
        if (!map)
            return;

        const layerId = data?.layerId;
        const payload = data?.data ?? data;
        if (!layerId || typeof layerId !== 'string')
            return;

        const layer = ((controller.config as any)?.style?.layers ?? []).find((item: StructuredLayerConfig) => item?.id === layerId);
        const explicitSourceRef = typeof layer?.sourceRef === 'string' && layer.sourceRef.trim() !== '' ? layer.sourceRef : '';
        const sourceId = explicitSourceRef || getSourceId(layerId);
        const sourceConfigs = normalizeSources((controller.config as any)?.style?.sources);
        const sourceType = explicitSourceRef
            ? sourceConfigs.find((source) => source.id === explicitSourceRef)?.sourceType
            : 'geojson';

        if (explicitSourceRef && !map.getSource(sourceId))
            return;
        if (!explicitSourceRef && !ensureFallbackGeoJsonSource(map, sourceId))
            return;

        const source = map.getSource(sourceId) as GeoJSONSource | undefined;
        if (!source || typeof (source as any).setData !== 'function')
            return;
        if (layer && !map.getLayer(layerId)) {
            const mlLayer = buildLayer(layer, sourceId, sourceType);
            if (mlLayer) {
                try {
                    map.addLayer(mlLayer as any);
                    trackManagedLayer(map, layerId);
                } catch (e) {
                    console.error(`[MapLibreGis] map.addLayer failed: ${layerId}`, e);
                }
            }
        }
        const geojson = normalizeGeoJson(payload);
        try {
            source.setData(geojson as any);
        } catch {
            return;
        }
    }

    function changeSourceData(data: any): void {
        const map = getMap();
        if (!map)
            return;

        const sourceId = data?.sourceId;
        const payload = data?.data ?? data;
        if (!sourceId || typeof sourceId !== 'string')
            return;

        const source = map.getSource(sourceId) as GeoJSONSource | undefined;
        if (!source)
            return;
        const geojson = normalizeGeoJson(payload);
        try {
            source.setData(geojson as any);
        } catch {
            return;
        }
    }

    function loadComponentData(): void {
        refreshLayersAndData(true);
    }

    /**
     * 将“结构化数据源配置”统一规范化为数组形式。
     * - 外部输入可能是对象/数组/混合结构，normalizeStructuredSources 会负责转换和记录 issues
     */
    function normalizeSources(raw: any): StructuredSourceConfig[] {
        return normalizeStructuredSources(raw).sources;
    }

    /**
     * 生成“base style 的特征 key”，用于检测 style 是否发生变化。
     * - styleUrl：使用 url:<url>
     *
     * 用途：
     * - 当 base style 变化时需要 map.setStyle(...)，否则 projection/sky/light 以及 layers/sources 可能要重新补齐
     */
    function buildBaseStyleKey(cfg?: MapLibreGisComponentProps | null): string {
        const base = (cfg as any)?.style?.base;
        if (base?.styleUrl && base.styleUrl.trim() !== '')
            return `url:${base.styleUrl}`;
        return 'empty';
    }

    /**
     * 应用依赖 style 的配置（projection / sky / light）。
     *
     * 为什么不只依赖 map.isStyleLoaded：
     * - isStyleLoaded 的语义比“可渲染”更严格，某些资源失败会导致它长期为 false
     * - 因此这里采用“尝试 apply + 失败后在后续时机重试”的策略
     */
    function applyStyleDependentConfigToMap() {
        const map = getMap();
        if (!map || !controller.config)
            return;
        const tryApply = () => {
            if (getMap() !== map) return false;
            try {
                applyProjection(map, (controller.config as any)?.style?.projection);
            } catch (e) {
                console.error('[MapLibreGis] applyProjection failed', e);
                return false;
            }
            try {
                applySky(map, resolveBaseStyle((controller.config as any)?.style), (controller.config as any)?.style?.sky);
            } catch (e) {
                console.error('[MapLibreGis] applySky failed', e);
            }
            try {
                applyLight(map, (controller.config as any)?.style?.light);
            } catch (e) {
                console.error('[MapLibreGis] applyLight failed', e);
            }
            return true;
        };

        if (tryApply())
            return;

        requestAnimationFrame(() => {
            tryApply();
        });

        try {
            map.once('style.load', () => {
                tryApply();
            });
        } catch (e) {
            console.error('[MapLibreGis] map.once(style.load) failed', e);
        }
        try {
            map.once('idle', () => {
                tryApply();
            });
        } catch (e) {
            console.error('[MapLibreGis] map.once(idle) failed', e);
        }
    }

    /**
     * 把 controller.config 的“效果类配置”应用到 map 上。
     *
     * - style 变化：优先 map.setStyle(...)；失败时 fallback 为 refreshMap 重建
     * - camera/cameraConstraints：直接调用 applyCamera/applyCameraConstraints
     * - interaction：直接调用 applyInteraction（可选先 resize，避免容器尺寸变化时的交互异常）
     * - projection/sky/light：交给 applyStyleDependentConfigToMap（内部有重试）
     */
    function applyConfigToMap(withResize?: boolean, prevConfig?: MapLibreGisComponentProps | null) {
        const map = getMap();
        if (!map || !controller.config)
            return;

        const nextStyleKey = buildBaseStyleKey(controller.config);
        const prevStyleKey = prevConfig ? buildBaseStyleKey(prevConfig) : baseStyleKey;
        const styleChanged = prevStyleKey !== '' && nextStyleKey !== prevStyleKey;
        baseStyleKey = nextStyleKey;

        if (styleChanged) {
            refreshMap();
            return;
        }

        try {
            applyCameraConstraints(map, (controller.config as any)?.style?.camera?.constraints);
        } catch (e) {
            console.error('[MapLibreGis] applyCameraConstraints failed', e);
        }
        try {
            applyCamera(map, (controller.config as any)?.style?.camera);
        } catch (e) {
            console.error('[MapLibreGis] applyCamera failed', e);
        }

        const applyInteractionNow = () => {
            try {
                applyInteraction(map, (controller.config as any)?.style?.interaction);
            } catch (e) {
                console.error('[MapLibreGis] applyInteraction failed', e);
            }
        };

        if (withResize) {
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    if (getMap() !== map) return;
                    try {
                        map.resize();
                    } catch (e) {
                        console.error('[MapLibreGis] map.resize failed', e);
                    }
                    applyInteractionNow();
                    applyStyleDependentConfigToMap();
                });
            });
        } else {
            applyInteractionNow();
            applyStyleDependentConfigToMap();
        }

        if (prevConfig) {
            const prevInteraction = (prevConfig as any)?.style?.interaction;
            const nextInteraction = (controller.config as any)?.style?.interaction;
            const clickToleranceChanged = (prevInteraction?.clickTolerance ?? undefined) !== (nextInteraction?.clickTolerance ?? undefined);
            const bearingSnapChanged = (prevInteraction?.bearingSnap ?? undefined) !== (nextInteraction?.bearingSnap ?? undefined);
            if (clickToleranceChanged && !(map as any).setClickTolerance)
                refreshMap();
            else if (bearingSnapChanged && !(map as any).setBearingSnap)
                refreshMap();
        }
    }

    /**
     * 刷新“运行态的 sources/layers 与数据 updater”。
     *
     * 触发时机：
     * - map loaded / styleLoaded 之后
     * - 配置 update() 后（在 applyConfigToMap 之后调用）
     *
     * 关键约束：
     * - 仅在 style 已加载完成（map.isStyleLoaded()）时执行；
     *   否则 addSource/addLayer 可能失败，且后续 style 变化会覆盖当前注入的资源。
     *
     * 执行顺序：
     * 1) applyLayers：清理并重新注入 sources/layers（或在 key 未变化时跳过）
     * 2) restartSourceUpdaters：重建 GeoJSON 的动态数据拉取器（dataMode=dataConfig）
     *
     * force：
     * - true：忽略内部“是否变化”的判定，强制刷新
     */
    function refreshLayersAndData(force?: boolean) {
        const map = getMap();
        if (!map)
            return;

        const isReady = map.isStyleLoaded();
        if (!isReady) {
            if (pendingLayersMap !== map) {
                pendingLayersMap = map;
                const retry = () => {
                    if (getMap() !== map || pendingLayersMap !== map) return;
                    pendingLayersMap = null;
                    refreshLayersAndData(true);
                };
                try {
                    map.once('load', retry);
                } catch (e) {
                    console.error('[MapLibreGis] map.once(load) failed', e);
                }
                try {
                    map.once('style.load', retry);
                } catch (e) {
                    console.error('[MapLibreGis] map.once(style.load) failed', e);
                }
                try {
                    map.once('idle', retry);
                } catch (e) {
                    console.error('[MapLibreGis] map.once(idle) failed', e);
                }
            }
            return;
        }

        applyLayers(force);
        restartSourceUpdaters(force);
    }

    /**
     * 生成“图层 → 默认数据源”映射的 sourceId。
     *
     * 说明：
     * - 当某个 layer 没有显式配置 sourceRef 时，会使用该规则生成一个稳定的默认 sourceId
     * - 用于兼容历史结构（layer.source 内联）以及最小化配置缺失时的行为
     */
    function getSourceId(layerId: string) {
        return `ml_src_${layerId}`;
    }

    function getRuntimeManagedLayerIds(map: MapLibreMap): Set<string> {
        return ((map as any).__mlgisManagedLayerIds ??= new Set<string>());
    }

    function getRuntimeManagedSourceIds(map: MapLibreMap): Set<string> {
        return ((map as any).__mlgisManagedSourceIds ??= new Set<string>());
    }

    function trackManagedLayer(map: MapLibreMap, layerId: string) {
        if (!managedLayerIds.includes(layerId))
            managedLayerIds.push(layerId);
        getRuntimeManagedLayerIds(map).add(layerId);
    }

    function trackManagedSource(map: MapLibreMap, sourceId: string) {
        if (!managedSourceIds.includes(sourceId))
            managedSourceIds.push(sourceId);
        getRuntimeManagedSourceIds(map).add(sourceId);
    }

    /**
     * 清理本 controller 托管（managed）的运行态资源。
     *
     * managedLayerIds/managedSourceIds 由 applyLayers 在 add 成功后写入，用于下一次刷新时清理。
     *
     * 注意点：
     * - 先 removeLayer 再 removeSource（MapLibre 要求 source 被 layer 引用时不能移除）
     * - 从后往前删除，避免数组删除时索引变化
     * - 全程 try/catch，避免个别资源异常导致后续清理中断
     */
    function clearManaged(map: MapLibreMap) {
        const runtimeLayerIds = getRuntimeManagedLayerIds(map);
        const layerIds = Array.from(new Set([...managedLayerIds, ...runtimeLayerIds]));
        for (let i = layerIds.length - 1; i >= 0; i--) {
            const id = layerIds[i];
            if (map.getLayer(id)) {
                try {
                    map.removeLayer(id);
                } catch (e) {
                    console.error(`[MapLibreGis] map.removeLayer failed: ${id}`, e);
                }
            }
        }
        managedLayerIds = [];
        runtimeLayerIds.clear();

        const runtimeSourceIds = getRuntimeManagedSourceIds(map);
        const sourceIds = Array.from(new Set([...managedSourceIds, ...runtimeSourceIds]));
        for (let i = sourceIds.length - 1; i >= 0; i--) {
            const id = sourceIds[i];
            if (map.getSource(id)) {
                try {
                    map.removeSource(id);
                } catch (e) {
                    console.error(`[MapLibreGis] map.removeSource failed: ${id}`, e);
                }
            }
        }
        managedSourceIds = [];
        runtimeSourceIds.clear();
    }

    function ensureFallbackGeoJsonSource(map: MapLibreMap, sourceId: string): boolean {
        if (map.getSource(sourceId)) {
            trackManagedSource(map, sourceId);
            return true;
        }
        try {
            map.addSource(sourceId, {
                type: 'geojson',
                data: emptyFeatureCollection(),
            } as SourceSpecification);
            trackManagedSource(map, sourceId);
            return true;
        } catch (e) {
            console.error(`[MapLibreGis] map.addSource failed: ${sourceId}`, e);
            return false;
        }
    }

    /**
     * 将当前 config 中的 sources/layers 注入到 MapLibre map。
     *
     * 设计策略：
     * - 使用 “全量重建” 而非 diff：
     *   每次认为 sources/layers 可能有较大结构变化（增删改/排序），因此先清理再 add
     * - 使用 managedKey（JSON.stringify({sources,layers})）做粗粒度缓存：
     *   在 key 未变化且非 force 的情况下跳过，减少频繁 update 的开销
     *
     * sources 注入：
     * - visible=false：跳过
     * - buildMapLibreSourceSpec 返回 null：表示缺少关键必填字段，跳过
     *
     * layers 注入：
     * - background 层不需要 source
     * - 其他层优先使用 layer.sourceRef；缺省时回退到 getSourceId(layer.id)
     * - 通过 sourceTypeById 给 buildLayer 提供 sourceType，辅助设置 vector 的 source-layer 等字段
     */
    function applyLayers(force?: boolean) {
        const map = getMap();
        if (!map)
            return;

        const sources = normalizeSources((controller.config as any)?.style?.sources);
        const layers = (controller.config?.style?.layers ?? []) as StructuredLayerConfig[];
        const nextKey = JSON.stringify({ sources, layers });
        const same = !force && nextKey === managedKey;
        if (!force && same)
            return;
        managedKey = nextKey;

        clearManaged(map);

        layers.forEach((layer) => {
            if (layer?.id && map.getLayer(layer.id)) {
                try {
                    map.removeLayer(layer.id);
                } catch (e) {
                    console.error(`[MapLibreGis] map.removeLayer failed: ${layer.id}`, e);
                }
            }
        });

        sources.forEach((src) => {
            if (src?.id && map.getSource(src.id)) {
                try {
                    map.removeSource(src.id);
                } catch (e) {
                    console.error(`[MapLibreGis] map.removeSource failed: ${src.id}`, e);
                }
            }
        });

        const sourceTypeById = new Map<string, StructuredSourceConfig['sourceType']>();
        sources.forEach((src) => {
            if (src.visible === false)
                return;
            const spec = buildMapLibreSourceSpec(src);
            if (!spec)
                return;
            try {
                map.addSource(src.id, spec as SourceSpecification);
                sourceTypeById.set(src.id, src.sourceType);
                trackManagedSource(map, src.id);
            } catch (e) {
                if (map.getSource(src.id)) {
                    sourceTypeById.set(src.id, src.sourceType);
                    trackManagedSource(map, src.id);
                    return;
                }
                console.error(`[MapLibreGis] map.addSource failed: ${src.id}`, e);
            }
        });

        layers.forEach((layer) => {
            const isBackground = layer.type === 'background';
            let sourceId = isBackground ? '' : (layer.sourceRef ?? '');
            let sourceType = sourceId ? sourceTypeById.get(sourceId) : undefined;
            if (!isBackground && sourceId && !sourceTypeById.has(sourceId))
                return;
            if (!isBackground && !sourceId) {
                sourceId = getSourceId(layer.id);
                if (!ensureFallbackGeoJsonSource(map, sourceId))
                    return;
                sourceType = 'geojson';
            }
            const mlLayer = buildLayer(layer, sourceId, sourceType);
            if (mlLayer) {
                try {
                    map.addLayer(mlLayer as any);
                    trackManagedLayer(map, layer.id);
                } catch (e) {
                    console.error(`[MapLibreGis] map.addLayer failed: ${layer.id}`, e);
                }
            }
        });
    }


    /**
     * 重建“数据源级数据 updater”（用于 GeoJSON dataMode=dataConfig）。
     *
     * 目标：
     * - 将项目数据源体系（ComponentDataUpdater）拉取到的数据，注入到 map.getSource(id).setData(...)
     * - 仅针对 geojson source，且需要 dataMode=dataConfig 且 dataConfig 存在
     *
     * 编辑器模式策略：
     * - base.previewDataInEditor=false：彻底关闭编辑器中的数据预览，销毁所有 updater
     * - base.previewDataInEditor=true：允许预览，但默认禁止 webSocket/mqtt（避免编辑器里常驻连接）
     *
     * 变更检测：
     * - 将符合条件的 sources 组合成 next key（包含 sourceId + dataConfig JSON），与 prev 对比
     * - 未变化且非 force 时跳过重建，减少频繁 update 带来的 destroy/create 抖动
     */
    function restartSourceUpdaters(force?: boolean) {
        const map = getMap();
        if (!map)
            return;

        const isEdit = mount.mode === DesignerMode.EDIT;
        const previewDataInEditor = (controller.config as any)?.style?.base?.previewDataInEditor !== false;
        if (isEdit && !previewDataInEditor) {
            sourceUpdaters.forEach(u => u.updater.destroy());
            sourceUpdaters = [];
            return;
        }

        const sources = normalizeSources((controller.config as any)?.style?.sources);
        const next = sources
            .filter(s => s.visible !== false && s.sourceType === 'geojson' && (s as any).dataMode === 'dataConfig' && (s as any).dataConfig)
            .map(s => `${s.id}:${JSON.stringify((s as any).dataConfig ?? null)}`)
            .join(',');
        const prev = sourceUpdaters.map(u => u.sourceId).join(',');
        if (!force && next === prev)
            return;

        sourceUpdaters.forEach(u => u.updater.destroy());
        sourceUpdaters = [];

        sources.forEach((src) => {
            if (src.visible === false || src.sourceType !== 'geojson' || (src as any).dataMode !== 'dataConfig' || !(src as any).dataConfig)
                return;

            if (isEdit) {
                const dataCfg = (src as any).dataConfig;
                const st = dataCfg?.sourceType;
                if (st === 'webSocket' || st === 'mqtt')
                    return;
            }

            const updater = controller.createHostDataUpdater(
                (data: any) => {
                    if (getMap() !== map) return;
                    if (layerErrDom) {
                        layerErrDom.remove();
                        layerErrDom = null;
                    }
                    changeSourceData({ sourceId: src.id, data });
                },
                () => {
                    if (getMap() === map && !layerErrDom && controller.container) {
                        layerErrDom = document.createElement('div');
                        layerErrDom.classList.add('view-error-message');
                        layerErrDom.innerText = '数据加载失败...';
                        controller.container.appendChild(layerErrDom);
                    }
                },
            );

            if (!updater) return;

            sourceUpdaters.push({ sourceId: src.id, updater });
            updater.run((src as any).dataConfig!, isEdit);
        });
    }

    return Object.assign(controller, {
        destroy,
        pauseRuntimeEffects,
        resumeRuntimeEffects,
        registerEvent,
        getMap,
        hasActiveMap: () => getMap() !== null,
        refreshMap,
        readCurrentProjection,
        applyLayers,
        changeData,
        changeSourceData,
        loadComponentData,
    });
}
