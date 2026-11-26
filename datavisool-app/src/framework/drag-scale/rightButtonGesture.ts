/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

/** The canvas reports movement. The browser may request a menu before or after release. */
export function createRightButtonGesture(canInteract: () => boolean, closeMenu: () => void) {
    let pressed = false;
    let dragging = false;
    let suppressNext = false;
    let pending: (() => void) | undefined;

    const close = () => {
        pending = undefined;
        closeMenu();
    };
    const reset = () => {
        pressed = false;
        dragging = false;
        suppressNext = false;
        close();
    };

    return {
        close,
        reset,
        beginRightPress() {
            if (!canInteract()) return;
            reset();
            pressed = true;
        },
        startRightDrag() {
            if (!canInteract() || !pressed) return;
            dragging = true;
            suppressNext = true;
            close();
        },
        endRightPress(dragged: boolean) {
            const wasPressed = pressed;
            const open = pending;
            pressed = false;
            dragging = false;
            pending = undefined;
            if (dragged || !canInteract()) {
                if (wasPressed) suppressNext = true;
                closeMenu();
                return;
            }
            suppressNext = false;
            open?.();
        },
        deferPointerOpen(open: () => void) {
            if (!canInteract() || dragging) return true;
            if (suppressNext) {
                suppressNext = false;
                return true;
            }
            if (!pressed) return false;
            pending = open;
            return true;
        },
    };
}
