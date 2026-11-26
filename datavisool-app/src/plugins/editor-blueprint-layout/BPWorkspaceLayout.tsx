/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

import {Suspense, useLayoutEffect, useRef, useState, type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {observer} from 'mobx-react';
import {Loading} from '@datavisool/ui';
import type {EditorBlueprintLayoutProps} from '@datavisool/sdk/plugin/contracts/editorBlueprintLayout';
import {BPWorkspaceUIStore} from './BPWorkspaceUIStore.ts';
import {useBPPortalTheme} from './useBPPortalTheme.ts';
import useBPPanelResize from './useBPPanelResize.ts';
import './BPWorkspaceShell.less';

const BPWorkspaceShell = observer(({
    renderCanvas, renderHeader, renderNodeLibrary, renderNodeConfig, footer, onModalOpen,
}: EditorBlueprintLayoutProps) => {
    const [panelState] = useState(() => new BPWorkspaceUIStore());
    const rootRef = useRef<HTMLDivElement>(null);
    const startResize = useBPPanelResize(panelState);
    const {leftOpen, rightOpen, activeNarrowPanel, rightWidth, nodeDragActive} = panelState;
    const [isNarrow, setIsNarrow] = useState(() => window.matchMedia('(max-width: 959px)').matches);

    useLayoutEffect(() => {
        const media = window.matchMedia('(max-width: 959px)');
        const handleChange = (event: MediaQueryListEvent) => setIsNarrow(event.matches);
        setIsNarrow(media.matches);
        media.addEventListener('change', handleChange);
        return () => media.removeEventListener('change', handleChange);
    }, []);
    useBPPortalTheme(rootRef, onModalOpen);

    const libraryVisible = panelState.isLeftLibraryVisible(isNarrow);
    const configVisible = rightOpen && (!isNarrow || !leftOpen || activeNarrowPanel === 'right');

    return (
        <div className="bp-workspace-shell blueprint-workspace-root"
             ref={rootRef}
             data-narrow-panel={activeNarrowPanel}
             data-left-open={leftOpen}
             data-right-open={rightOpen}
             style={{'--bp-config-width': `${rightWidth}px`} as CSSProperties}>
            <main className="bp-workspace-canvas">{renderCanvas(panelState.openRight)}</main>
            <div className="bp-workspace-header" data-bp-ui>
                {renderHeader({
                    configVisible,
                    onToggleConfig: configVisible ? panelState.closeRight : panelState.openRight,
                })}
            </div>
            <div className={`bp-workspace-left${leftOpen && !libraryVisible ? ' bp-workspace-left--narrow-collapsed' : ''}`}
                 data-bp-ui>
                {renderNodeLibrary({
                    open: leftOpen,
                    visible: libraryVisible,
                    dragging: nodeDragActive,
                    onOpen: panelState.openLeft,
                    onClose: panelState.closeLeft,
                    onDragChange: panelState.setNodeDragActive,
                })}
            </div>
            <div className={`bp-workspace-right${configVisible ? '' : ' bp-workspace-right--hidden'}`}
                 data-bp-ui
                 aria-hidden={!configVisible}>
                {renderNodeConfig({visible: configVisible, onClose: panelState.closeRight})}
                <div className="bp-right-resize-handle" onPointerDown={startResize} aria-hidden="true"/>
            </div>
            <div className="bp-workspace-footer" data-bp-ui>{footer}</div>
        </div>
    );
});

export default function BPWorkspaceLayout(props: EditorBlueprintLayoutProps) {
    return createPortal(
        <div className="bp-workspace-overlay">
            <Suspense fallback={<Loading/>}>
                <BPWorkspaceShell {...props}/>
            </Suspense>
        </div>,
        document.body,
    );
}
