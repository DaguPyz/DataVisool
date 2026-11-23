# Component Development

DataVisool Web supports built-in and server components. Build a custom server component with `datavisool-cli`, then upload it to use it in the designer. The CLI maps the component SDK, React, and UI packages to global objects provided by the current Web host.

`Create component → implement its definition, controller, and view → preview locally → package as ZIP → upload to Web`

- [Develop a Server Component with the CLI](/develop/develop_pro.md): Create, preview, build, and upload a component.
- [Configuration Panels and JSON Schema UI](/develop/ui.md): Describe controls with a schema and update component configuration through the controller.

The current template uses `@datavisool/sdk`. It no longer uses the older `light-chaser-interface`, `light-chaser-types`, `light-chaser-ui`, or `light-chaser-util` packages. To build a JSON Schema configuration panel, the current Web host supports `DatavisoolGUI` from `@datavisool/ui/schema`. See [Configuration Panels and JSON Schema UI](/develop/ui.md) to add this UI development dependency.
