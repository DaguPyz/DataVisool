/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {observer} from "mobx-react";
import {useEditorShell} from '@/shared/designer/EditorShellContext.ts';
import './DesignerLeft.less';
import {Suspense, type KeyboardEvent} from 'react';
import LeftMenus from "./LeftMenus.tsx";
export const DesignerLeft = observer(() => {
    const shell = useEditorShell();
    const panels = shell.readDockPanels();
    const {activePanelId, open} = shell.readDockState();
    const Panel = open && panels.find(panel => panel.id === activePanelId && panel.presentation !== 'floating')?.Panel;

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== 'Escape' || !open)
            return;
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="listbox"], [role="option"], [aria-haspopup="listbox"], .datavisool-select-panel, .datavisool-searchable-select-panel, .datavisool-dropdown-popup, [data-escape-boundary]'))
            return;
        event.preventDefault();
        event.stopPropagation();
        shell.closeDockPanel();
    };

    return (
        <div className={`designer-left ${Panel ? 'is-panel-open' : ''}`}
             data-viewport-ui="" onKeyDown={handleKeyDown}>
            <LeftMenus panels={panels}/>
            {Panel && <div className="designer-left-panel" data-workspace-occlusion="left" data-viewport-ui="">
                <Suspense key={activePanelId}>
                    <Panel open onClose={() => {
                        if (shell.isDockPanelOpen(activePanelId)) shell.closeDockPanel();
                    }}/>
                </Suspense>
            </div>}
        </div>
    );
})

export default DesignerLeft;
