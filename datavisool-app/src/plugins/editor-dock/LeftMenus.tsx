/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {observer} from "mobx-react";
import './LeftMenus.less';
import {useEditorLayout} from '@/shared/designer/EditorLayoutContext.ts';
import type {EditorDockPanel} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {useEffect, useRef} from "react";
import {useDataVisoolUITranslate} from '@datavisool/ui/basic';
import useToolbarMagnification from "@/shared/components/toolbar/useToolbarMagnification.ts";

const LeftMenus = observer(({panels}: {panels: readonly EditorDockPanel[]}) => {
    const uiTranslate = useDataVisoolUITranslate();
    const editorLayout = useEditorLayout();
    const toolbarRef = useToolbarMagnification('y', '.menu-item');
    const {activePanelId, open} = editorLayout.readDockState();
    const dockButtonsRef = useRef(new Map<string, HTMLButtonElement>());
    const wasPanelOpenRef = useRef(open);

    useEffect(() => {
        if (wasPanelOpenRef.current && !open && editorLayout.consumeDockFocusRestore()) {
            const focus = () => {
                if (!editorLayout.readDockState().open)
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
    }, [activePanelId, open, editorLayout]);

    const groups = new Map<string, EditorDockPanel[]>();
    for (const panel of panels) {
        const key = panel.group ?? '';
        const group = groups.get(key);
        if (group) group.push(panel);
        else groups.set(key, [panel]);
    }

    return (
        <div ref={toolbarRef} className="designer-left-menus" data-viewport-ui="" data-toolbar-magnification="">
            {[...groups].map(([group, items]) => (
                <div className="designer-left-menu-group" key={group}>
                    {items.map(({id, icon, label, title}) => {
                        const expanded = open && id === activePanelId;
                        return (
                            <button key={id} type="button" ref={element => {
                                if (element) dockButtonsRef.current.set(id, element);
                                else dockButtonsRef.current.delete(id);
                            }} className={`menu-item ${expanded ? 'menu-item-active' : ''}`}
                                    aria-label={uiTranslate(label)} aria-expanded={expanded}
                                    title={uiTranslate(title ?? label)} onClick={() => editorLayout.openDockPanel(id, {toggle: true})}>
                                <span className="menu-item-icon">{icon}</span>
                                <span className="menu-item-content">{uiTranslate(label)}</span>
                            </button>
                        );
                    })}
                </div>
            ))}
        </div>
    );
})

export default LeftMenus;
