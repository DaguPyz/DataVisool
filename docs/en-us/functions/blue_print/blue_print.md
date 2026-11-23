# Blueprints

Blueprints connect component events, variable changes, and page logic into executable flows. Open Blueprint from the Main Designer to place nodes on the canvas, connect their anchors, and configure node parameters in the node settings panel.

![Blueprint editor overview in the Web app](../../quick_start/assets/designer-blueprint.webp)

## Interface Areas

| Area | Purpose |
| --- | --- |
| Node library on the left | Switch between Layer Nodes, Function Nodes, and Global Variables; search for nodes and drag them onto the canvas |
| Center canvas | Place nodes and connect output anchors to input anchors |
| Node settings on the right | Double-click a canvas node to review its anchors, basic information, and settings specific to that node |
| Pages and zoom at the bottom | Switch, add, rename, or delete Blueprint pages; view the page overview and adjust canvas zoom |

Each Blueprint page saves its own nodes, connections, and layout. Split complex logic across pages by business stage.

## Node Categories

- **Layer Nodes:** Represent components on the Main Designer canvas. Available events and actions depend on the component definition.
- **Function Nodes:** Currently include Global Entry, Conditional, Logic, Show/Hide, WebSocket, MQTT, Timer, and Modal.
- **Global Variables:** Represent global variables created in the Main Designer. Use them to update variables from a Blueprint and respond to data changes.

Input and output anchors determine which connections are allowed. Check what an anchor does, then drag from an output anchor to an input anchor. For node details, see [Function Nodes](/functions/blue_print/function_node.md), [Layer Nodes](/functions/blue_print/layer_node.md), and [Global Variables](/functions/blue_print/global_variable.md).

## Typical Workflow

1. In the Main Designer, prepare the components or global variables that need to interact.
2. Open Blueprint and drag the corresponding nodes from the left.
3. Connect the anchors and double-click nodes to configure their parameters.
4. Save the project, then preview it and check the flow's result.

> The Blueprint editor supports keyboard navigation, canvas zoom, and node dragging. On narrow screens, the sidebars collapse; open the node library and settings panel separately.
