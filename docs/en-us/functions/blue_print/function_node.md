# Function Nodes

Function Nodes handle branching, data, communication, and page display in a Blueprint. After dragging in a node, double-click it to open its settings panel on the right. Each node shows only the anchors and parameters it supports.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Blueprint Function Node library](../../assets/web-2026-10/blueprint-functions.webp)

## Available Nodes

| Node | Anchors and behavior |
| --- | --- |
| Global | No input. Emits once after all components finish loading; useful for starting an initialization flow. |
| Conditional | Accepts **Evaluate** input. Connect the result to the **True** or **False** branch. |
| Logic | Accepts **Execute** input. Runs the configured handler and passes its return value through **After Execution**. Both synchronous values and `Promise` results continue through the flow. |
| Show/Hide | Accepts **Toggle Visibility** input. Select a scope in the settings and pass a component ID or array of IDs to show the corresponding components. |
| WebSocket | Accepts **Initialize** and **Send Data** inputs; emits **On Open**, **On Message**, and **On Close** outputs. |
| MQTT | Accepts **Subscribe to Topic** and **Send Data** inputs; emits **On Open**, **On Message**, and **On Close** outputs. |
| Timer | Emits **On Tick** repeatedly at the interval configured for the node. |
| Modal | Accepts **Open** input and displays the specified canvas component as configured in the node. |

## Usage Notes

- Write handlers for Conditional and Logic nodes in the settings panel on the right. Conditional selects one branch; Logic passes its return value to subsequent nodes.
- For Show/Hide, first select which components to control in the settings panel. Pass a component ID (string) or multiple IDs (array) along the connection to specify the targets.
- WebSocket and MQTT nodes need a service address and protocol settings that the browser can connect to. If the service is unavailable, business data cannot be sent or received; check the address, protocol, and network.
- Timer and Modal nodes do not have a general **After Execution** output. Connect their available anchors as needed.

For node relationships and anchors, see the [Blueprint overview](/functions/blue_print/blue_print.md).
