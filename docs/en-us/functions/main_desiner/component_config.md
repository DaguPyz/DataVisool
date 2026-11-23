# Component Configuration

Double-click a component on the canvas to activate its configuration. The right-side menu shows settings available for the selected component. Double-click a group to activate the whole group. To open a component inside a group, hold `Shift` while double-clicking it. To select a child component on its own, hold the primary modifier key (`Ctrl` on Windows or `⌘` on macOS) while selecting it.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Component Configuration panel in the Web app](../../assets/web-2026-10/designer-config.webp)

## Common Settings

- **Basic:** Review component information and adjust basic properties such as position and size.
- **Style:** Configure the appearance and content options available for the component.
- **Theme:** Choose a theme preset for the current component. See [Themes](/functions/main_desiner/theme.md) for details.
- **Filters:** Adjust blur, brightness, contrast, opacity, saturation, and hue for the component.
- **Data:** Configure static data, API, shared API, database, global variable, WebSocket, or MQTT sources supported by the component. While editing a loop container, the component data panel provides only static example data.
- **Mapping:** When a component supports data mapping, bind data fields to chart axes or other component fields.

The settings menu varies by component, and some components provide additional options of their own.

## Configuration Helpers

Use the configuration panel to copy a component ID or its configuration JSON, or restore the component's default configuration. For a component that supports multiple states, use the state-management controls to create, switch, rename, or delete states. See [Component States](/functions/main_desiner/component_multi_status.md).

For references to global variables in data sources, see [Global Variables](/functions/main_desiner/global_variable.md). Configure shared APIs and databases in [API Management](/functions/home/api.md) and [Database Management](/functions/home/database.md), respectively.
