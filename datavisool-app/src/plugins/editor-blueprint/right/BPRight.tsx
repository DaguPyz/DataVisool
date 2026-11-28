/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import {Suspense, useLayoutEffect, useRef, useEffect, useReducer} from 'react';
import type {EditorBlueprintConfigLayoutProps} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import './BPRight.less';
import {observer} from 'mobx-react';
import {useEditorBlueprintSession} from '../session/EditorBlueprintSessionContext.tsx';
import {Accordion, Loading} from '@datavisool/ui';
import {IconX} from '@datavisool/icons';
import BlueprintNodeEnabledConfig from '@/framework/blueprint/BlueprintNodeEnabledConfig.tsx';
import {useBlueprintNodeRegistry} from '../node/BlueprintNodeRegistryContext.tsx';

const BPRight = observer(({visible, onClose}: EditorBlueprintConfigLayoutProps) => {
    const uiTranslate = useDataVisoolUITranslate();
    const panelRef = useRef<HTMLElement>(null);
    const [, refreshConfig] = useReducer((value: number) => value + 1, 0);
    const session = useEditorBlueprintSession();
    const registry = useBlueprintNodeRegistry();
    const manager = session;
    const {activeNode} = session.rightStore;
    const activeNodeController = activeNode ? manager.currPageNodeControllers[activeNode] : undefined;
    const activeNodeLayout = activeNode ? manager.currentPageManager?.bpNodeLayoutMap?.[activeNode] : undefined;
    const nodeConfig = activeNodeLayout ? activeNodeController?.getConfig() : undefined;
    const apList = nodeConfig ? [...(nodeConfig.input ?? []), ...(nodeConfig.output ?? [])] : [];
    const presentation = activeNodeLayout?.type ? registry.get(activeNodeLayout.type)?.editor : undefined;
    const BasicConfig = presentation?.BasicConfigView ?? BlueprintNodeEnabledConfig;
    const ConfigView = presentation?.ConfigView;
    const readLayers = () => session.readLayerConfigs();

    useEffect(() => {
        if (!activeNodeController)
            return;
        const unsubscribe = activeNodeController.subscribe(refreshConfig);
        refreshConfig();
        return unsubscribe;
    }, [activeNodeController]);

    useLayoutEffect(() => {
        if (panelRef.current)
            panelRef.current.inert = !visible;
    }, [visible]);

    return (
        <aside ref={panelRef}
               className="bp-right"
               data-bp-ui
               aria-hidden={!visible}
               data-open={visible}>
            <div className="bp-right-header">
                <span>{uiTranslate("节点配置")}</span>
                <button type="button"
                        className="bp-right-close"
                        aria-label={uiTranslate("关闭节点配置面板")}
                        title={uiTranslate("关闭")}
                        onClick={onClose}>
                    <IconX size={16} aria-hidden="true"/>
                </button>
            </div>
            {nodeConfig && activeNodeController ? (
                <div className="bp-node-config">
                    <div className="bp-node-config-header">
                        <div className="bp-node-config-name">{nodeConfig.name}</div>
                        <div className="bp-node-config-info">{`${nodeConfig.id} | ${nodeConfig.type}`}</div>
                    </div>
                    <div className="bp-node-config-list">
                        <div className="bp-ap-info-list">
                            <Accordion label={uiTranslate("锚点信息")} defaultActive={true}>
                                {apList.map(ap => (
                                    <div className="bp-ap-info-item" key={ap.id}>
                                        <div className={`bp-ap-info-type ${ap.type === 0 ? 'type-input' : 'type-output'}`}>
                                            {ap.type === 0 ? uiTranslate("输入") : uiTranslate("输出")}
                                        </div>
                                        <div className="bp-ap-info-name">{ap.name}</div>
                                    </div>
                                ))}
                            </Accordion>
                        </div>
                        <div className="bp-node-config-detail">
                            <Accordion label={uiTranslate("基础配置")} defaultActive={true}>
                                <Suspense fallback={<Loading/>}>
                                    <BasicConfig controller={activeNodeController} readLayers={readLayers}/>
                                </Suspense>
                            </Accordion>
                        </div>
                        {ConfigView && (
                            <div className="bp-node-config-detail">
                                <Accordion label={uiTranslate("节点配置")} defaultActive={true}>
                                    <Suspense fallback={<Loading/>}>
                                        <ConfigView controller={activeNodeController} readLayers={readLayers}/>
                                    </Suspense>
                                </Accordion>
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="node-config-empty-info">{uiTranslate("请双击画布节点查看配置")}</div>
            )}
        </aside>
    );
});

export default BPRight;
