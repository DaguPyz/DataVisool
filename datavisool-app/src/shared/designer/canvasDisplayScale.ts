/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

/** Expose the display scale to components inside this canvas element. */
export function setCanvasDisplayScale(canvas: HTMLElement, x: number, y: number): void {
    canvas.style.setProperty('--datavisool-canvas-scale-x', String(Number.isFinite(x) && x > 0 ? x : 1));
    canvas.style.setProperty('--datavisool-canvas-scale-y', String(Number.isFinite(y) && y > 0 ? y : 1));
}
