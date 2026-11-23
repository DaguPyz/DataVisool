# Blueprint Workflow

![Blueprint workflow illustration in the Web app](../../quick_start/assets/designer-blueprint.webp)

1. In the Main Designer, create the components or global variables that need to interact.
2. Open Blueprint and select the page to edit.
3. On the left, select **Layer Nodes**, **Function Nodes**, or **Global Variables**. Search for nodes and drag them onto the canvas.
4. Drag from an output anchor to an input anchor to define the execution order.
5. Double-click a node to review its anchors and configure it in the panel on the right.
6. Save the project, then preview it, trigger the event, and check the result.

Layer Nodes usually emit component events, Function Nodes evaluate or process them, and Layer Nodes perform actions. Global Variable nodes read or write values and can trigger subsequent flows when a value changes.

## Troubleshooting Order

- **A Layer Node is missing:** Check that its component is on the Main Designer canvas.
- **A global variable is missing:** Create it in the Main Designer first.
- **A connection fails:** Connect an output anchor to an input anchor and check which anchors the current node supports.
- **Nothing runs in Preview:** Confirm that the project was saved, the event source actually emits the event, and the Conditional result is as expected.

Layer Nodes and Global Variable nodes usually allow only one instance each; duplicate additions are restricted. Create a [Blueprint Page](/functions/blue_print/bp_sub_page.md) to split a flow into multiple parts.
