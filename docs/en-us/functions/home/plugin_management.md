# Plugin Management

System administrators can open **Plugin management** in the workbench sidebar (`/home/plugins`). Install ZIP files only from trusted sources because plugins run code in the browser. Upload legacy server component packages under [Server Components](/functions/home/server_component.md).

## Find a plugin

Search by name or ID and filter by category, source, or runtime status. Select a plugin name in either card or list view to inspect its description, version, capabilities, and dependencies.

- **Built-in** plugins come from the application startup list and start with the application. You can inspect them here, but there is no individual uninstall action.
- **Installed** plugins come from installation records on the server. **Startup setting** determines whether the application tries to load the plugin at startup. **Runtime status** shows what happened in this browser tab. An enabled plugin can still be waiting for dependencies.

## Install and maintain plugins

1. Select **Upload plugin** and choose a ZIP built with the [application plugin CLI](/develop/app_plugins.md). A first installation enables the plugin by default.
2. Open the details and check for **Active**. **Disable** keeps the installation record. Use **Enable** to start the plugin again.
3. To upgrade, select **Update version** and choose a ZIP with the same ID and a new version. The startup setting is preserved. Refresh other open tabs to check the running version.
4. Review startup dependents before removal. **Uninstall** ➔ **Confirm uninstall** removes the installation record and plugin files.

## Troubleshoot activation

- For **Waiting for dependencies**, find the missing capability ID and enable its provider. If a provider cannot be disabled or removed, check which plugins depend on it at startup and disable those first.
- For **Entry load failed** or **Activation failed**, read the error details. Check that the entry is accessible and the plugin version is compatible. After fixing the issue, select **Retry activation** on the enabled plugin.
- Runtime dependencies are needed when using a feature. For example, the weather panel can open before the weather query service is available. Enable the service to run a query.
