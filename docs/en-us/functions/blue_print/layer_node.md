# Layer Nodes

Layer Nodes correspond to components on the Main Designer canvas. Components already on the canvas appear in the **Layer Nodes** list on the left of Blueprint. Drag a node onto the canvas to use events and actions defined by that component.

![Layer Nodes in Blueprint in the Web app](../../quick_start/assets/designer-blueprint.webp)

## Anchors Come from Component Definitions

- **Output anchors** represent events the component can emit, such as load complete or click.
- **Input anchors** represent actions Blueprint can call, such as show, hide, update data, or switch state.

Anchors vary by component. The designer provides common actions for showing, hiding, updating styles, updating data, and switching states. Components may also define their own events and actions. The anchor details on the right show what the current node actually supports.

## Steps

1. Add and configure a component in the Main Designer.
2. Open Blueprint, find the component in **Layer Nodes**, and drag it onto the canvas.
3. Connect the output anchor for a component event to a subsequent node, or connect an earlier node to the input anchor for a component action.
4. Double-click the node to confirm its actual anchors and configuration.

For example, a button's click event can trigger a Conditional node and then connect to a show or data-update action on another component.
