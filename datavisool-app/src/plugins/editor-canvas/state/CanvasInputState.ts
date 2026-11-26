/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

import {action, makeObservable, observable} from 'mobx';
import type {ContextMenuScope} from '@datavisool/sdk/plugin/contracts/contextMenu';
import {createRightButtonGesture} from '@/framework/drag-scale/rightButtonGesture.ts';
import {getContext} from '@/visloom/index.ts';

export interface CanvasMenuCandidate {
    readonly id: string;
    readonly name: string;
    readonly locked: boolean;
}

type PrepareCanvasMenu = (position: readonly [number, number]) => readonly CanvasMenuCandidate[];

/** Canvas-only input data used by selection, shortcuts and hit testing. */
export class CanvasInputState {
    pointerTarget: EventTarget | null = null;
    readonly rightButton: ReturnType<typeof createRightButtonGesture>;
    private prepare: PrepareCanvasMenu | null = null;

    constructor(
        private readonly canEdit: () => boolean,
        readonly menu: ContextMenuScope = getContext().get('editor-canvas', 'contextMenu').createScope(),
    ) {
        this.rightButton = createRightButtonGesture(canEdit, () => menu.close());
        makeObservable(this, {pointerTarget: observable.ref, setPointerTarget: action, reset: action});
    }

    setPointerTarget = (target: EventTarget | null) => {
        if (this.canEdit()) this.pointerTarget = target;
    };

    setCanvasMenuPrepare = (prepare: PrepareCanvasMenu | null) => { this.prepare = prepare; };
    prepareCanvasMenu = (position: readonly [number, number]) => this.prepare?.(position) ?? [];

    reset = () => {
        this.pointerTarget = null;
        this.rightButton.reset();
    };
}
