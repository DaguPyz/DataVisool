/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {InteractionEngine} from '@datavisool/interaction-engine';
import {createEditorCanvasStateFixture} from './support/editorCanvasStateFixture.ts';

vi.mock('@/framework/core/ScaleAction.ts', () => ({default: {doScale: vi.fn()}}));

import ViewportController from '@/plugins/editor-canvas/viewport/ViewportController.ts';

describe('wheel input during canvas pointer gestures', () => {
    let controller: ViewportController;
    let canvasState: ReturnType<typeof createEditorCanvasStateFixture>;
    let viewportStore: ReturnType<typeof createEditorCanvasStateFixture>['viewportStore'];
    let inputState: ReturnType<typeof createEditorCanvasStateFixture>['inputState'];
    let viewport: HTMLDivElement;
    let artboard: HTMLDivElement;
    let engine: InteractionEngine | undefined;
    const camera = {translationX: 0, translationY: 0, scale: 1};

    const pointer = (target: EventTarget, type: string, init: PointerEventInit = {}) => {
        target.dispatchEvent(new PointerEvent(type, {bubbles: true, cancelable: true, pointerId: 1, ...init}));
    };
    const wheel = (target: EventTarget = artboard, init: WheelEventInit = {}) => {
        // Some browsers report buttons=0 even while a pointer is held down.
        const event = new WheelEvent('wheel', {bubbles: true, cancelable: true, deltaY: 100, buttons: 0, ...init});
        target.dispatchEvent(event);
        return event;
    };

    const expectPressReleased = (suppressesContextMenu: boolean) => {
        const open = vi.fn();
        if (suppressesContextMenu) expect(inputState.rightButton.deferPointerOpen(open)).toBe(true);
        expect(inputState.rightButton.deferPointerOpen(open)).toBe(false);
        expect(open).not.toHaveBeenCalled();
    };

    beforeEach(() => {
        canvasState = createEditorCanvasStateFixture();
        viewportStore = canvasState.viewportStore;
        inputState = canvasState.inputState;
        vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
        vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
        vi.stubGlobal('cancelAnimationFrame', vi.fn());
        viewportStore.setCamera(camera);
        viewportStore.setToolMode('select');
        inputState.reset();
        const ruler = document.createElement('div');
        ruler.className = 'datavisool-ruler-content';
        viewport = document.createElement('div');
        viewport.className = 'designer-ds-container';
        viewport.tabIndex = -1;
        let capturedPointer: number | null = null;
        viewport.setPointerCapture = vi.fn((id: number) => { capturedPointer = id; });
        viewport.releasePointerCapture = vi.fn((id: number) => {
            if (capturedPointer !== id) return;
            capturedPointer = null;
            pointer(viewport, 'lostpointercapture', {pointerId: id});
        });
        viewport.hasPointerCapture = (id: number) => capturedPointer === id;
        artboard = document.createElement('div');
        viewport.append(artboard);
        ruler.append(viewport);
        document.body.append(ruler);
        viewport.getBoundingClientRect = () => new DOMRect(0, 0, 1280, 800);
        artboard.getBoundingClientRect = () => new DOMRect(
            viewportStore.translationX, viewportStore.translationY, 1920 * viewportStore.scale, 1080 * viewportStore.scale,
        );
        controller = new ViewportController({
            eventOperateStore: canvasState.eventOperateStore,
            inputState,
            viewportStore,
            input: {isActive: () => false, isActiveWithExactModifiers: () => false, subscribePressedState: () => () => {}},
            viewport, artboard, getArtboardBounds: () => ({x: 0, y: 0, width: 1920, height: 1080}),
        });
    });

    afterEach(() => {
        engine?.destroy();
        engine = undefined;
        controller.destroy();
        inputState.reset();
        document.body.replaceChildren();
        vi.unstubAllGlobals();
    });

    test.each([false, true])('keeps a dragged layer under the pointer despite wheel input (Alt: %s)', (altKey) => {
        const layer = {id: 'layer', x: 200, y: 250, width: 100, height: 100, rotate: 0};
        const element = document.createElement('div');
        element.id = layer.id;
        element.style.transform = 'translate(200px, 250px)';
        artboard.append(element);
        let selectedIds: string[] = [];
        const commit = vi.fn();
        engine = new InteractionEngine({
            container: artboard, eventContainer: viewport, coordinateContainer: artboard,
            getScale: () => viewportStore.scale,
            getLayers: () => [layer], getSelectedIds: () => selectedIds,
            getElementById: () => element, snapMode: 'off',
            onSelect: (ids) => { selectedIds = ids; }, onDragEnd: commit,
        });
        engine.mount();

        pointer(element, 'pointerdown', {clientX: 220, clientY: 270, buttons: 1});
        pointer(window, 'pointermove', {clientX: 280, clientY: 330, buttons: 1});
        expect(wheel(artboard, {altKey}).defaultPrevented).toBe(true);
        pointer(window, 'pointerup', {clientX: 300, clientY: 350});

        expect(viewportStore.camera).toEqual(camera);
        expect(commit).toHaveBeenCalledWith([{id: 'layer', x: 280, y: 330}]);
        wheel();
        expect(viewportStore.translationY).toBe(-100);
    });

    test.each([1, 2])('does not interrupt a canvas pan with wheel zoom (button: %s)', (button) => {
        const buttons = button === 1 ? 4 : 2;
        pointer(artboard, 'pointerdown', {button, buttons, clientX: 100, clientY: 100});
        pointer(viewport, 'pointermove', {buttons, clientX: 120, clientY: 120});
        wheel(viewport, {altKey: true});
        wheel(viewport);
        pointer(viewport, 'pointerup', {button, clientX: 140, clientY: 140});

        expect(viewportStore.camera).toEqual({...camera, translationX: 40, translationY: 40});
    });

    test.each(['blur', 'lostpointercapture', 'pointercancel'])('stops right-button panning after %s without moving to interruption coordinates', (eventType) => {
        pointer(artboard, 'pointerdown', {button: 2, buttons: 2, clientX: 100, clientY: 100});
        pointer(viewport, 'pointermove', {buttons: 2, clientX: 120, clientY: 130});
        const stoppedCamera = viewportStore.camera;
        expect(inputState.rightButton.deferPointerOpen(vi.fn())).toBe(true);

        if (eventType === 'blur') window.dispatchEvent(new Event('blur'));
        else if (eventType === 'lostpointercapture') viewport.releasePointerCapture(1);
        else pointer(document.body, 'pointercancel');

        expect(viewportStore.camera).toEqual(stoppedCamera);
        expect(viewport.hasPointerCapture(1)).toBe(false);
        expect(viewport.classList.contains('datavisool-workspace-panning')).toBe(false);
        expectPressReleased(true);
        pointer(window, 'pointerup', {button: 2});
        pointer(viewport, 'pointermove', {clientX: 180, clientY: 180});
        expect(viewportStore.camera).toEqual(stoppedCamera);

        wheel();
        expect(viewportStore.translationY).toBe(stoppedCamera.translationY - 100);
        pointer(artboard, 'pointerdown', {button: 2, buttons: 2, clientX: 200, clientY: 200});
        pointer(viewport, 'pointermove', {buttons: 2, clientX: 230, clientY: 230});
        pointer(viewport, 'pointerup', {button: 2, clientX: 230, clientY: 230});
        expect(viewportStore.translationX).toBe(stoppedCamera.translationX + 30);
    });

    test.each([0, 1, 2])('finishes panning when button %s is released outside the viewport', (button) => {
        const buttons = button === 0 ? 1 : button === 1 ? 4 : 2;
        if (button === 0) viewportStore.setToolMode('hand');
        pointer(artboard, 'pointerdown', {button, buttons, clientX: 100, clientY: 100});
        pointer(viewport, 'pointermove', {buttons, clientX: 120, clientY: 130});
        pointer(document.body, 'pointerup', {button, clientX: 140, clientY: 150});

        expect(viewportStore.camera).toEqual({...camera, translationX: 40, translationY: 50});
        expect(viewport.hasPointerCapture(1)).toBe(false);
        expect(viewport.classList.contains('datavisool-workspace-panning')).toBe(false);
        expectPressReleased(button === 2);
        pointer(viewport, 'pointermove', {clientX: 200, clientY: 200});
        expect(viewportStore.camera).toEqual({...camera, translationX: 40, translationY: 50});
    });

    test.each([0, 1, 2])('stops panning when pointermove reports button %s released without pointerup', (button) => {
        const buttons = button === 0 ? 1 : button === 1 ? 4 : 2;
        if (button === 0) viewportStore.setToolMode('hand');
        pointer(artboard, 'pointerdown', {button, buttons, clientX: 100, clientY: 100});
        pointer(viewport, 'pointermove', {buttons, clientX: 120, clientY: 130});
        pointer(viewport, 'pointermove', {buttons: 0, clientX: 180, clientY: 180});

        expect(viewportStore.camera).toEqual({...camera, translationX: 20, translationY: 30});
        expect(viewport.hasPointerCapture(1)).toBe(false);
        expect(viewport.classList.contains('datavisool-workspace-panning')).toBe(false);
        expectPressReleased(button === 2);
        wheel();
        expect(viewportStore.translationY).toBe(-70);
    });

    test('preserves a pending context menu on an ordinary right click', () => {
        pointer(artboard, 'pointerdown', {button: 2, buttons: 2, clientX: 100, clientY: 100});
        const showMenu = vi.fn();
        expect(inputState.rightButton.deferPointerOpen(showMenu)).toBe(true);
        expect(showMenu).not.toHaveBeenCalled();
        pointer(viewport, 'pointerup', {button: 2, clientX: 100, clientY: 100});

        expect(showMenu).toHaveBeenCalledOnce();
        expectPressReleased(false);
        expect(viewportStore.camera).toEqual(camera);
    });

    test('discards a pending right-click menu when the gesture is interrupted before moving', () => {
        pointer(artboard, 'pointerdown', {button: 2, buttons: 2, clientX: 100, clientY: 100});
        const showMenu = vi.fn();
        expect(inputState.rightButton.deferPointerOpen(showMenu)).toBe(true);
        window.dispatchEvent(new Event('blur'));

        expect(showMenu).not.toHaveBeenCalled();
        expectPressReleased(true);
        expect(viewportStore.camera).toEqual(camera);
    });

    test('does not end a pan when a different pointer is released', () => {
        pointer(artboard, 'pointerdown', {button: 2, buttons: 2, clientX: 100, clientY: 100});
        pointer(window, 'pointerup', {pointerId: 2});
        pointer(viewport, 'pointermove', {buttons: 2, clientX: 130, clientY: 140});

        expect(viewportStore.camera).toEqual({...camera, translationX: 30, translationY: 40});
        expect(inputState.rightButton.deferPointerOpen(vi.fn())).toBe(true);
    });

    test('cleans up an active pan when the viewport controller is destroyed', () => {
        pointer(artboard, 'pointerdown', {button: 2, buttons: 2, clientX: 100, clientY: 100});
        pointer(viewport, 'pointermove', {buttons: 2, clientX: 120, clientY: 130});
        const stoppedCamera = viewportStore.camera;
        controller.destroy();

        expect(viewport.hasPointerCapture(1)).toBe(false);
        expect(viewport.classList.contains('datavisool-workspace-panning')).toBe(false);
        expectPressReleased(true);
        pointer(viewport, 'pointermove', {buttons: 2, clientX: 180, clientY: 180});
        expect(viewportStore.camera).toEqual(stoppedCamera);
    });

    test.each(['pointerup', 'pointercancel', 'blur'])('resumes wheel input after %s outside the viewport', (eventType) => {
        pointer(artboard, 'pointerdown', {buttons: 1});
        wheel();
        expect(viewportStore.camera).toEqual(camera);
        if (eventType === 'blur') window.dispatchEvent(new Event('blur'));
        else pointer(document.body, eventType);

        wheel();
        expect(viewportStore.translationY).toBe(-100);
        wheel(artboard, {altKey: true});
        expect(viewportStore.scale).toBeCloseTo(1 / 1.2);
    });

    test('waits for every active pointer to finish', () => {
        pointer(artboard, 'pointerdown', {pointerId: 1, buttons: 1});
        pointer(artboard, 'pointerdown', {pointerId: 2, buttons: 1});
        pointer(window, 'pointerup', {pointerId: 1});
        wheel();
        expect(viewportStore.camera).toEqual(camera);
        pointer(window, 'pointercancel', {pointerId: 2});
        wheel();
        expect(viewportStore.translationY).toBe(-100);
    });

    test('preserves native scrolling inside a component while the pointer is held', () => {
        const scroller = document.createElement('div');
        scroller.style.overflowY = 'auto';
        Object.defineProperties(scroller, {clientHeight: {value: 100}, scrollHeight: {value: 400}, scrollTop: {value: 20}});
        artboard.append(scroller);
        pointer(scroller, 'pointerdown', {buttons: 1});

        expect(wheel(scroller).defaultPrevented).toBe(false);
        expect(viewportStore.camera).toEqual(camera);
    });
});
