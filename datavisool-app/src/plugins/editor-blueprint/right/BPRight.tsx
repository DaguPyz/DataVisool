/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import React, {useLayoutEffect, useRef, useState, useEffect, useReducer} from 'react';
import './BPRight.less';
import {observer} from 'mobx-react';
import {useEditorBlueprintSession} from '../session/EditorBlueprintSessionContext.tsx';
import {Accordion} from '@datavisool/ui';
import {Close} from '@icon-park/react';
import BPNodeCommonConfig from './BPNodeCommonConfig.tsx';
import {blueprintNodePresentations} from '../node/BlueprintNodeDefinitions.ts';

export interface BPRightProps {
    onResizeStart?: React.PointerEventHandler<HTMLDivElement>;
}

const BPRight: React.FC<BPRightProps> = observer(({onResizeStart}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const panelRef = useRef<HTMLElement>(null);
    const [, refreshConfig] = useReducer((value: number) => value + 1, 0);
    const [isNarrow, setIsNarrow] = useState(() => window.matchMedia('(max-width: 959px)').matches);
    const session = useEditorBlueprintSession();
    const manager = session;
    const {activeNode} = session.rightStore;
    const {leftOpen, rightOpen, activeNarrowPanel} = session.workspaceUIStore;
    const panelVisible = rightOpen && (!isNarrow || !leftOpen || activeNarrowPanel === 'right');
    const activeNodeController = activeNode ? manager.currPageNodeControllers[activeNode] : undefined;
    const activeNodeLayout = activeNode ? manager.currentPageManager?.bpNodeLayoutMap?.[activeNode] : undefined;
    const nodeConfig = activeNodeLayout ? activeNodeController?.getConfig() : undefined;
    const apList = nodeConfig ? [...(nodeConfig.input ?? []), ...(nodeConfig.output ?? [])] : [];
    const ConfigComponent = activeNodeLayout?.type ? blueprintNodePresentations[activeNodeLayout.type]?.ConfigView : undefined;

    useEffect(() => {
        if (!activeNodeController)
            return;
        const unsubscribe = activeNodeController.subscribe(refreshConfig);
        refreshConfig();
        return unsubscribe;
    }, [activeNodeController]);

    useEffect(() => {
        const media = window.matchMedia('(max-width: 959px)');
        const handleChange = (event: MediaQueryListEvent) => setIsNarrow(event.matches);
        setIsNarrow(media.matches);
        media.addEventListener('change', handleChange);
        return () => media.removeEventListener('change', handleChange);
    }, []);

    useLayoutEffect(() => {
        if (panelRef.current)
            panelRef.current.inert = !panelVisible;
    }, [panelVisible]);

    return (
        <aside ref={panelRef}
               className="bp-right"
               data-bp-ui
               aria-hidden={!panelVisible}
               data-open={panelVisible}>
            <div className="bp-right-resize-handle" onPointerDown={onResizeStart} aria-hidden="true"/>
            <div className="bp-right-header">
                <span>{uiTranslate("节点配置")}</span>
                <button type="button"
                        className="bp-right-close"
                        aria-label={uiTranslate("关闭节点配置面板")}
                        title={uiTranslate("关闭")}
                        onClick={() => session.workspaceUIStore.closeRight()}>
                    <Close size={16} aria-hidden="true"/>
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
                                <BPNodeCommonConfig controller={activeNodeController}/>
                            </Accordion>
                        </div>
                        {ConfigComponent && (
                            <div className="bp-node-config-detail">
                                <Accordion label={uiTranslate("节点配置")} defaultActive={true}>
                                    <ConfigComponent controller={activeNodeController}/>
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
