# Component Development

For new canvas components, workbench pages, or services, see [Application Plugin Development](/develop/app_plugins.md). Use `datavisool-cli plugin` to create and package a plugin and [Plugin Management](/functions/home/plugin_management.md) to install it.

To maintain legacy server components, use the deprecated top-level `create`, `dev`, and `build` commands. Upload the resulting ZIP under [Server Components](/functions/home/server_component.md). The following steps cover this workflow.

`Create component → implement its definition, controller, and view → preview locally → package as ZIP → upload to Web`

- [Develop a Server Component with the CLI](/develop/develop_pro.md): Create, preview, build, and upload a component.
- [Configuration Panels and JSON Schema UI](/develop/ui.md): Describe controls with a schema and update component configuration through the controller.

The current template uses `@datavisool/sdk`. It no longer uses the older `light-chaser-interface`, `light-chaser-types`, `light-chaser-ui`, or `light-chaser-util` packages. To build a JSON Schema configuration panel, the current Web host supports `DatavisoolGUI` from `@datavisool/ui/schema`. See [Configuration Panels and JSON Schema UI](/develop/ui.md) to add this UI development dependency.
