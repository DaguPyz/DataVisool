/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {observer} from "mobx-react";
import {useEditorLayout} from '@/shared/designer/EditorLayoutContext.ts';
import './DesignerLeft.less';
import {Suspense, type KeyboardEvent} from 'react';
import LeftMenus from "./LeftMenus.tsx";
export const DesignerLeft = observer(() => {
    const editorLayout = useEditorLayout();
    const panels = editorLayout.readDockPanels();
    const {activePanelId, open} = editorLayout.readDockState();
    const Panel = open && panels.find(panel => panel.id === activePanelId && panel.presentation !== 'floating')?.Panel;

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== 'Escape' || !open)
            return;
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="listbox"], [role="option"], [aria-haspopup="listbox"], .datavisool-select-panel, .datavisool-searchable-select-panel, .datavisool-dropdown-popup, [data-escape-boundary]'))
            return;
        event.preventDefault();
        event.stopPropagation();
        editorLayout.closeDockPanel();
    };

    return (
        <div className={`designer-left ${Panel ? 'is-panel-open' : ''}`}
             data-viewport-ui="" onKeyDown={handleKeyDown}>
            <LeftMenus panels={panels}/>
            {Panel && <div className="designer-left-panel" data-workspace-occlusion="left" data-viewport-ui="">
                <Suspense key={activePanelId}>
                    <Panel open onClose={() => {
                        if (editorLayout.isDockPanelOpen(activePanelId)) editorLayout.closeDockPanel();
                    }}/>
                </Suspense>
            </div>}
        </div>
    );
})

export default DesignerLeft;
