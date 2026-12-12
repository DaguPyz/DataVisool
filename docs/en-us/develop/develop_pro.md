# Develop Server Components with the CLI

Server components run in the browser. Use `datavisool-cli` to create a component project, preview it locally, and package it as a ZIP. Then upload the package from the **Server Components** page in DataVisool Web.

## Requirements and Project Setup

You need Node.js, pnpm, and basic TypeScript and React knowledge. The repository contains `datavisool-cli` version `0.3.0`. This page uses the deprecated commands for maintaining server components. For new plugins see [Application Plugin Development](/develop/app_plugins.md).

```bash
# Run from the DataVisool repository root
pnpm install
pnpm run build:packages
node ./datavisool-cli/bin/index.js create my-components /absolute/path/my-components

# Replace the paths with your component and DataVisool directories
cd /absolute/path/my-components
pnpm add -D /path/to/DataVisool/datavisool-sdk
pnpm install
```

`create <name> [destination]` copies the template to the destination and sets the generated project's `package.json` name to `<name>`. By default, the destination directory has the same name. If it already exists, the CLI asks whether to overwrite it. The sample component is in `src/components/remote-button/`.

This setup lets the component project use the SDK and CLI from the current source repository. During development, run the CLI source file from the component project to preview and build:

```bash
node /path/to/DataVisool/datavisool-cli/bin/index.js dev
node /path/to/DataVisool/datavisool-cli/bin/index.js build remote-button
```

The template still declares `@datavisool/sdk: ^0.1.0`. The commands above link the locally built SDK to the component project. The template's `dev` and `build` scripts require `datavisool-cli` on the command path. Running the repository script directly works without a global install.

## Develop and Preview Locally

```bash
node /path/to/DataVisool/datavisool-cli/bin/index.js dev
```

Open `http://localhost:3000/`. The home page lists components recognized from the template. Select one to preview its view and edit its own configuration panel. In the standalone preview, a notice appears for a built-in configuration panel provided by the host. Verify the final configuration in the DataVisool Web designer.

The preview server uses `http://localhost:3000/` by default.

## Component Files

The template organizes files by component:

| File | Purpose |
| --- | --- |
| `definition.ts` | Defines the unique `compKey`, component name, initial configuration, preview image, configuration-panel mapping, and Blueprint events. Keep `source: 'remote'` in the result of `getBaseInfo()`. |
| `controller.ts` | Extends the SDK controller, creates and destroys component instances, updates configuration, data, and themes, and registers Blueprint events. |
| `component.tsx` | React view. The template uses `forwardRef` to expose methods for updating configuration and binding events. |
| `config.tsx` | React configuration form. Call `controller.update(...)` when a control changes. |
| `component.module.less` | Component styles. |
| `*.png` | Preview images shown in the Component Library. |

The template uses `@datavisool/sdk`. During a CLI build, dependencies are mapped to global objects in the Web host: `react` to `React`; `react-dom` and `react-dom/client` to `ReactDOM`; `@datavisool/sdk` and its public subpaths to `DataVisoolSDK`; `@datavisool/sdk/types` to `DataVisoolTypes`; and `@datavisool/ui` and its public subpaths to `DataVisoolUI`. The current Web host exports these globals. The CLI also registers component definitions in `__DATAVISOOL_REMOTE_COMPONENT_TEMP__`. Do not use the old `LightChaserInterface`, `LightChaserUtil`, or legacy registration global names in a component.

`compKey` must be unique. In the sample, `base.type` in the initial configuration matches `compKey`. The definition class must extend the SDK's `AbstractDesignerDefinition` and return base information, initial configuration, controller, preview image, and configuration-panel mapping. Blueprint uses `getEventList()` to show events the component can emit.

The controller must implement the `AbstractDesignerController` lifecycle. `create(container, config, executor, index?)` receives the container, initial configuration, Blueprint executor, and optional loop index. `update()` merges configuration and refreshes the view; `changeData()` updates component data; `registerEvent()` forwards component interactions to Blueprint; and `destroy()` releases the component instance. The component implements its own data loading. To respond to theme changes, update and refresh it in `updateTheme()`.

## Build and Upload

```bash
node /path/to/DataVisool/datavisool-cli/bin/index.js build
```

Without a component name, the CLI builds component directories under `src/components/` that contain `definition.ts`. Specify one directory name to build a single component; pass multiple names as separate arguments or comma-separated values:

```bash
node /path/to/DataVisool/datavisool-cli/bin/index.js build remote-button
node /path/to/DataVisool/datavisool-cli/bin/index.js build remote-button,remote-chart
```

Each component produces `dist/<组件目录名>.zip`, with its entry JavaScript and static resources such as `assets/` under `dist/<组件目录名>/`. Select the generated ZIP to upload and keep its styles and images in the package.

1. Sign in to Web and open **Server Components** management.
2. Select **Upload** and choose `dist/<组件目录名>.zip`.
3. After upload succeeds, find the component in the designer's Component Library and add it to the canvas.

To update an uploaded component, use **Replace** in the management page. Before deleting a component, confirm that no project references it.
