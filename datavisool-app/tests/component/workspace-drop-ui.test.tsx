/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {render, screen} from '@testing-library/react';
import {describe, expect, test} from 'vitest';

import FloatingEditorLayout from '@/plugins/editor-floating-layout/FloatingEditorLayout.tsx';
import {getMainCanvasDropPoint} from '@/plugins/editor-canvas/viewport/ArtboardDropTarget.ts';
import WorkspaceZoomControls from '@/plugins/editor-zoom-controls/WorkspaceZoomControls.tsx';
import {EditorRegionsContext} from '@datavisool/sdk/plugin/contracts/editorLayout';
import {ViewportStore} from '@/plugins/editor-canvas/viewport/ViewportStore.ts';

const viewportStore = new ViewportStore();

describe('floating workspace drop boundaries', () => {
    test('rejects drops on zoom controls while accepting the same point on the artboard', () => {
        const {container} = render(<EditorRegionsContext.Provider value={name => {
            if (name === 'canvas') return <div className="designer-ds-container"><div id="artboard"/></div>;
            if (name === 'zoomControls') return <WorkspaceZoomControls controls={viewportStore}/>;
            return null;
        }}><FloatingEditorLayout/></EditorRegionsContext.Provider>);
        const canvas = container.querySelector<HTMLElement>('#artboard')!;
        const point = {x: 500, y: 760};
        const canvasSize = {width: 1920, height: 1080};
        const zoomControls = screen.getByRole('group', {name: '画布缩放'});
        const controls = [zoomControls, ...zoomControls.querySelectorAll('button, input, svg, span')];

        for (const target of controls)
            expect(getMainCanvasDropPoint(point, canvas, viewportStore.camera, canvasSize, target)?.within).toBe(false);
        expect(getMainCanvasDropPoint(point, canvas, viewportStore.camera, canvasSize, canvas))
            .toEqual({position: point, within: true});
    });
});
