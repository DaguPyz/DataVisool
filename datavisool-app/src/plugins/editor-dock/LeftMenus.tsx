/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {observer} from "mobx-react";
import './LeftMenus.less';
import {useEditorShell} from '@/shared/designer/EditorShellContext.ts';
import type {EditorAssistantPanel, EditorDockPanel} from '@datavisool/sdk/plugin/contracts/editorShell';
import {useEffect, useRef} from "react";
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import useToolbarMagnification from "@/shared/components/toolbar/useToolbarMagnification.ts";

const LeftMenus = observer(({panels, assistant}: {panels: readonly EditorDockPanel[]; assistant?: EditorAssistantPanel}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const shell = useEditorShell();
    const toolbarRef = useToolbarMagnification('y', '.menu-item, .ai-driven-button');
    const {activePanelId, open, assistantVisible} = shell.readDockState();
    const dockButtonsRef = useRef(new Map<string, HTMLButtonElement>());
    const wasPanelOpenRef = useRef(open);

    useEffect(() => {
        if (wasPanelOpenRef.current && !open && shell.consumeDockFocusRestore()) {
            const focus = () => {
                if (!shell.readDockState().open)
                    dockButtonsRef.current.get(activePanelId)?.focus();
            };
            wasPanelOpenRef.current = open;
            if (typeof window.requestAnimationFrame === 'function') {
                const frame = window.requestAnimationFrame(focus);
                return () => window.cancelAnimationFrame(frame);
            }
            const timer = window.setTimeout(focus, 0);
            return () => window.clearTimeout(timer);
        }
        wasPanelOpenRef.current = open;
    }, [activePanelId, open, shell]);

    const changeMenu = (menu: string) => {
        if (assistantVisible) shell.setAssistantVisible(false);
        shell.openDockPanel(menu, {toggle: true});
    };

    const buildClassifyList = () => {
        const classifyArr = [];
        for (let i = 0; i < panels.length; i++) {
            const {icon, label: name, id: key} = panels[i];
            const expanded = open && key === activePanelId;
            classifyArr.push(
                <button type="button" key={key} ref={(element) => {
                    if (element)
                        dockButtonsRef.current.set(key, element);
                    else
                        dockButtonsRef.current.delete(key);
                }} className={`menu-item ${expanded ? "menu-item-active" : ""}`}
                     aria-label={uiTranslate(name)} aria-expanded={expanded}
                     title={uiTranslate(name)} onClick={() => changeMenu(key)}>
                    <div className={'menu-item-icon'}>{icon}</div>
                    <span className={'menu-item-content'} title={uiTranslate(name)}>{uiTranslate(name)}</span>
                </button>
            )
        }
        return classifyArr;
    }

    return (
        <div ref={toolbarRef} className={'designer-left-menus'} data-viewport-ui="" data-toolbar-magnification="">
            <div className={'designer-left-menus-top'}>
                {buildClassifyList()}
            </div>
            {assistant && <div className={'designer-left-menus-bottom'}>
                <button
                    type="button"
                    className={`ai-driven-button ${assistantVisible ? "ai-driven-button-active" : ""}`}
                    onClick={() => shell.setAssistantVisible(!assistantVisible)}
                    title={uiTranslate(assistant.title)}
                    aria-label={uiTranslate(assistant.label)} aria-expanded={assistantVisible}
                >
                    {assistant.icon}
                    <span className="ai-driven-button-label">{uiTranslate(assistant.label)}</span>
                </button>
            </div>}
        </div>
    );
})

export default LeftMenus;
