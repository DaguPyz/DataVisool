# Application Plugin Development

Application plugins can add canvas components, workbench pages, or services. Use `datavisool-cli plugin` to create a project, test it locally, and send the ZIP to a system administrator for installation.

## Create a project

Install Node.js and pnpm. Open Bash in the DataVisool repository root to use the bundled CLI (`0.3.0`). The example creates a new `sales-chart` directory next to the repository. Choose an unused destination and keep the same terminal open for subsequent commands.

```bash
pnpm install
pnpm run build:packages
CLI="$PWD/datavisool-cli/bin/index.js"
node "$CLI" --version
node "$CLI" plugin create acme.sales-chart ../sales-chart --template component
cd ../sales-chart
```

| `--template` | Example | What to check |
| --- | --- | --- |
| `component` | Sales bar chart | Add the component in the designer and check the chart |
| `service` | Weather query | Provides `acme.weatherQuery` for the weather panel |
| `workbench` | Weather panel | Open the panel in the workbench and query sample weather with the service template |
| `blank` (default) | Empty plugin | Implement your own feature in the entry module |

## Edit the plugin

- `manifest.json` defines the plugin identity and dependencies. Keep `id` stable and change `version` for each release. The `sdk` range is `^0.2.0` in this example. Test older plugins against the intended host before upgrading.
- `requires` lists capabilities needed for activation. `runtimeRequires` lists capabilities needed when using specific features. `provides` lists capabilities offered by this plugin. Use capability IDs in all three arrays and `[]` for unused arrays.
- Export a named `activate(context)` function from `src/entry.ts` to register features. Optionally export `deactivate()` to clean up resources. After building, the manifest's `entry` points to `./esm/entry.js` inside the package.

## Test locally

1. Run `node "$CLI" plugin dev` in the plugin directory. The server listens on `127.0.0.1` and tries port `5173` first. Copy the actual URL printed by the CLI.
2. Open DataVisool in a browser on the same computer. In [Settings](/functions/home/setting.md) ➔ **Developer mode**, paste the URL into **Local development URL** and select **Connect**. Edit the source to see the rebuilt plugin.
3. For a remote site, append `--origin https://dashboard.example.com` to the development command. Substitute the site's scheme, host, and port without a path. If the connection fails, check local network permissions in the browser.
4. The development connection applies to this tab only. Select **Disconnect**, then press `Ctrl+C` in the terminal to stop the server.

## Package and install

Build and validate the ZIP from the plugin directory. Adjust the filename if you changed the example ID or version.

```bash
node "$CLI" plugin build
node "$CLI" plugin validate dist/acme.sales-chart-1.0.0.zip
```

Give `dist/<id>-<version>.zip` to a system administrator to upload and check activation in [Plugin Management](/functions/home/plugin_management.md). Validation checks package structure, manifest, and entry exports. Test the actual feature in the application.
