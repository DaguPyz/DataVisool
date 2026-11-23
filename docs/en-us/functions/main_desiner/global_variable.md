# Global Variables

Global variables are saved in the current project and can be reused by component data sources, request parameters, and Blueprints. Open **Global Variables** in the left sidebar to create a variable. The list shows each variable's name, update method, and number of bound components, and provides edit, copy, and delete actions.

## Create a Variable

1. Select **New Global Variable** in the Global Variables panel.
2. Set a variable name and data source. Available sources are static values, API, shared API, database, WebSocket, and MQTT.
3. Set a static default value. It is used until the data source returns its first result.
4. To actively refresh bound components when the variable changes, enable **Active Rendering**.

## Use a Placeholder

In supported configuration fields, reference a variable as `#{key}`, where `key` is its name and may contain English letters, digits, `_`, and `-`. These fields support placeholders:

| Data Source | Supported Fields |
| --- | --- |
| API | URL, request headers, request parameters, filters |
| Shared API | Filters |
| Database | SQL statement, filters |
| WebSocket | URL, filters |
| MQTT | URL, topic, filters |

For example, if the variable is named `deviceId`, enter `#{deviceId}` as an API parameter value.

## Use as a Component Data Source

In a component's **Data** settings, select Global Variables and choose a variable. Its current value is provided directly to the component, which is then bound to that variable. If Active Rendering is enabled, an update to the variable refreshes the bound component.

## Use as a Blueprint Node

Add a variable from the Global Variables node in the Blueprint sidebar. Connect its **On Data Change** output to a subsequent node. Use the **Update Data** input to update the variable value.
