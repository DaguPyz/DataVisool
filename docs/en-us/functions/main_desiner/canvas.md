# Canvas

The canvas in the center of the workspace is where you place and edit components. Open Canvas Settings from the Main Designer toolbar. After changing the width, height, screen-fit mode, or grid settings, select **OK** to apply the changes.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Canvas Settings in the Web app](../../assets/web-2026-10/designer-canvas.webp)

## Canvas Size and Screen Fit

Set canvas dimensions in pixels. Choose from these screen-fit modes:

- **Adaptive:** Scale to the display area while preserving the original aspect ratio; blank space may appear when the ratios differ.
- **Fit Width:** Scale based on the display area's width. Scroll vertically if the canvas exceeds the available height.
- **Fit Height:** Scale based on the display area's height. Scroll horizontally if the canvas exceeds the available width.
- **Fit Screen:** Fit width and height independently to the display area; this may change the canvas aspect ratio.
- **No Adaptation:** Display the canvas at its original width and height without scaling it to the screen.

## Marquee Selection and Snap to Grid

Canvas Settings provides a **Full Containment Selection** switch. When enabled, a marquee must fully contain a component to select it. When disabled, any component that intersects the marquee can be selected.

Enable **Snap to Grid** to set drag and resize increments. Moving or resizing a component aligns its position and dimensions to the corresponding increments. When disabled, components do not snap to those grid steps. The magnet button in the bottom toolbar controls a separate layout-snapping behavior for nearby components and canvas edges; see [Automatic Snapping](/functions/main_desiner/auto_snapping.md).

## Pan and Zoom

The toolbar provides Select and Hand tools; hold Space to switch to the Hand tool temporarily. By default, you can also hold the right mouse button to pan the canvas, or hold `Alt` (use `Option` on macOS) while scrolling the mouse wheel to zoom. The current zoom level appears at the bottom of the workspace.
