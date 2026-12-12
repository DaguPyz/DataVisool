<!-- Licensed under the DataVisool License. See the LICENSE file distributed with this software. -->
# DataVisool Web - Project Overview

## 1. Project Introduction
**DataVisool Web** is a modern, high-performance **Low-Code/No-Code Data Visualization Screen Designer** based on the React technology stack.
- **Architecture**: Monorepo (Single Repository) managed via `pnpm workspace`.
- **Core Capability**: Provides WYSIWYG interface building, Blueprint logical orchestration, and multi-source data integration (HTTP, WebSocket, MQTT).

## 2. Technology Stack

### Core Framework
- **Frontend**: [React 18](package.json) + [TypeScript](package.json)
- **Build Tool**: [Vite 5](package.json) (Fast development and build experience)
- **Package Manager**: **pnpm** (Workspace support)

### State Management & Logic
- **State Management**: [MobX 6](package.json) (Responsive state handling for designer and runtime)
- **Logic Orchestration**: **Blueprint System** (Node-based visual logic editing)

### Visualization & UI
- **Charts**: 
    - [ECharts 5](package.json) (Core chart engine)
    - [@antv/g2plot](package.json) (Statistical charts)
- **UI Components**:
    - [Ant Design (antd)](package.json): General UI components
    - **@datavisool/ui** provides shared UI components from the Web workspace.
- **Component SDK** `@datavisool/sdk` is maintained in the Web workspace and provides types, component contracts, and utilities shared with Desktop.
- **Canvas Interaction**:
    - `@datavisool/interaction-engine`: Component interaction and selection

## 3. Project Structure

The project follows a Monorepo structure defined in `pnpm-workspace.yaml`.

### Workspace Packages

| Package Name | Path | Description |
| :--- | :--- | :--- |
| **datavisool-app** | `datavisool-app/` | **Main Application Core**. Contains the Designer, Blueprint system, Renderer, and entry points. |
| `datavisool-cli` | `datavisool-cli/` | Application plugin and legacy server component development and packaging |
| `@datavisool/icons` | `datavisool-icons/` | Shared icons |
| `@datavisool/interaction-engine` | `datavisool-interaction-engine/` | Canvas interactions |
| `@datavisool/sdk` | `datavisool-sdk/` | Plugin and component contracts, package validation, and utilities |
| `@datavisool/ui` | `datavisool-ui/` | Shared React components |

Web-specific authentication, permissions, and other capabilities absent from the shared SDK are maintained by the App.

### Core Application Modules (`datavisool-app/src`)

`src/index.tsx` ➔ `src/bootstrap/startApplication.ts` ➔ `src/bootstrap/appPlugins.ts`. The initial runtime checks server status with the language and initial setup plugins. Once the server is ready, the app stops this runtime, starts the main plugin list, mounts the UI, and restores enabled external plugins.

- `src/visloom` handles dependency ordering, activation, service registration, events, and cleanup.
- `src/plugins/editor-canvas`, `editor-blueprint`, and `editor-layers` own the canvas, blueprint editor, and layer panel.
- `src/plugins/designer-model`, `designer-session`, and `designer-runtime` provide the designer model, editing session, and project runtime.
- `src/plugins/components` provides canvas components. `src/shared` holds common chart, UI, and editor modules.

See [Run from Source](../docs/en-us/start.md), [Application Plugin Development](../docs/en-us/develop/app_plugins.md), and [Plugin Management](../docs/en-us/functions/home/plugin_management.md).
