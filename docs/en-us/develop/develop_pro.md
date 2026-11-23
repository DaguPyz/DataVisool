# Develop Server Components with the CLI

Server components run in the browser. Use `datavisool-cli` to create a component project, preview it locally, and package it as a ZIP. Then upload the package from the **Server Components** page in DataVisool Web.

## Requirements and Project Setup

You need Node.js, pnpm, and a basic understanding of TypeScript and React. Both the current CLI source package and command are named `datavisool-cli`; its source version is `0.2.0`, and its `package.json` does not declare a minimum Node.js version. The current public npm registry does not have `datavisool-cli`, so run the CLI from the DataVisool-Desktop source repository and link the local SDK in the component project first:

```bash
# 在 DataVisool-Desktop 仓库根目录执行
pnpm install
pnpm -F @datavisool/sdk build
node ./datavisool-cli/bin/index.js create my-components /absolute/path/my-components

# 在组件项目目录执行；本地路径替换为 DataVisool-Desktop 仓库位置
cd /absolute/path/my-components
pnpm add -D /path/to/DataVisool-Desktop/datavisool-sdk
pnpm install
```

`create <name> [destination]` copies the template to the destination and sets the generated project's `package.json` name to `<name>`. By default, the destination directory has the same name. If it already exists, the CLI asks whether to overwrite it. The sample component is in `src/components/remote-button/`.

This setup lets the component project use the SDK and CLI from the current source repository. During development, run the CLI source file from the component project to preview and build:

```bash
node /path/to/DataVisool-Desktop/datavisool-cli/bin/index.js dev
node /path/to/DataVisool-Desktop/datavisool-cli/bin/index.js build remote-button
```

The template's `package.json` includes `dev` and `build` scripts that call the global `datavisool-cli` command. After the CLI is officially published, install it with `npm install -g datavisool-cli` and use those scripts. After installation, confirm the version with `datavisool-cli --version`. The SDK version range in the template is `@datavisool/sdk: ^0.1.0`.

## Develop and Preview Locally

```bash
node /path/to/DataVisool-Desktop/datavisool-cli/bin/index.js dev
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
node /path/to/DataVisool-Desktop/datavisool-cli/bin/index.js build
```

Without a component name, the CLI builds component directories under `src/components/` that contain `definition.ts`. Specify one directory name to build a single component; pass multiple names as separate arguments or comma-separated values:

```bash
node /path/to/DataVisool-Desktop/datavisool-cli/bin/index.js build remote-button
node /path/to/DataVisool-Desktop/datavisool-cli/bin/index.js build remote-button,remote-chart
```

Each component produces `dist/<组件目录名>.zip`, with its entry JavaScript and static resources such as `assets/` under `dist/<组件目录名>/`. Select the generated ZIP to upload and keep its styles and images in the package.

1. Sign in to Web and open **Server Components** management.
2. Select **Upload** and choose `dist/<组件目录名>.zip`.
3. After upload succeeds, find the component in the designer's Component Library and add it to the canvas.

To update an uploaded component, use **Replace** in the management page. Before deleting a component, confirm that no project references it.
