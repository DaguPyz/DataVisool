/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */

/** Leave room for the header, footer and open panels when fitting the artboard. */
export function getFloatingCanvasInsets(viewport: HTMLElement) {
    const bounds = viewport.getBoundingClientRect();
    const insets = {left: 0, top: 76, right: 0, bottom: 72};
    const workspace = viewport.closest('.designer-workspace-shell');
    workspace?.querySelectorAll<HTMLElement>('[data-workspace-occlusion]').forEach(panel => {
        const rect = panel.getBoundingClientRect();
        if (!rect.width || !rect.height || rect.bottom <= bounds.top || rect.top >= bounds.bottom
            || rect.right <= bounds.left || rect.left >= bounds.right) return;
        if (panel.dataset.workspaceOcclusion === 'left') {
            insets.left = Math.max(insets.left, rect.right - bounds.left + 16);
        } else if (panel.dataset.workspaceOcclusion === 'right') {
            insets.right = Math.max(insets.right, bounds.right - rect.left + 16);
        }
    });
    return insets;
}
