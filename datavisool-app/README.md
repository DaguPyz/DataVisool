<!-- Licensed under the DataVisool License. See the LICENSE file distributed with this software. -->
# DataVisool Web 项目文档

## 1. 项目概述 (Project Overview)

**DataVisool Web (LC Pro)** 是一款基于 React 技术的现代化**低代码/无代码数据可视化大屏设计器**。它旨在帮助开发者和业务人员通过图形化界面，快速构建专业级的数据仪表盘、大屏展示和人机交互界面（HMI）。

**核心价值：**
- **所见即所得**：通过拖拽组件、配置属性即可完成页面搭建。
- **逻辑编排**：内置“蓝图”系统，通过节点连线实现复杂的交互逻辑，无需编写代码。
- **多数据源**：支持 HTTP、WebSocket、MQTT 等多种数据接入方式。

## 2. 技术架构 (Technical Architecture)

项目采用现代前端 Monorepo 架构构建：

- **包管理器**：**pnpm** (使用 Workspace 管理多包依赖)
- **核心框架**：React 18 + TypeScript
- **构建工具**：Vite
- **状态管理**：MobX (用于管理设计器复杂的全局状态)
- **UI 组件库**：
    - `antd`: 通用 UI 组件
    - `@datavisool/ui`（工作区共享 UI 组件库）
- **组件 SDK**：`@datavisool/sdk`，由 Web 工作区维护，提供与 Desktop 共用的类型、组件接口和工具
- **图表渲染**：ECharts, @antv/g2plot
- **画布交互**：`@datavisool/interaction-engine`
- **本地存储**：localforage (IndexedDB)

## 3. 目录结构与 Workspace (Directory Structure)

前端工作区在 `pnpm-workspace.yaml` 中配置：

### 3.1 Workspace Packages

| 包名 (Package) | 目录 | 说明 |
| :--- | :--- | :--- |
| **datavisool-app** | `/datavisool-app` | **主应用核心**。包含设计器主体、画布、蓝图系统及运行时逻辑。 |
| `datavisool-cli` | `/datavisool-cli` | 应用插件及旧版服务器组件的开发和打包 |
| `@datavisool/icons` | `/datavisool-icons` | 共享图标库 |
| `@datavisool/interaction-engine` | `/datavisool-interaction-engine` | 画布交互引擎 |
| `@datavisool/sdk` | `/datavisool-sdk` | 插件和组件契约、插件包校验及共享工具 |
| `@datavisool/ui` | `/datavisool-ui` | 共享 React 组件库 |

Web 专用的登录、权限及其他共享 SDK 未提供的能力由 App 自行维护。

### 3.2 核心应用模块 (`datavisool-app/src`)

`src/index.tsx` ➔ `src/bootstrap/startApplication.ts` ➔ `src/bootstrap/appPlugins.ts`。入口先启动语言和首次设置插件。服务就绪后停止引导实例，按正式清单启动插件并挂载界面，再恢复已启用的外部插件。

- `src/visloom` 负责插件依赖、激活、服务注册、事件分发和停用清理。
- `src/plugins/editor-canvas` 负责画布，`src/plugins/editor-blueprint` 负责蓝图编辑，`src/plugins/editor-layers` 负责图层面板。
- `src/plugins/components` 负责图表、文本和媒体等画布组件。
- `src/shared` 存放图表、通用界面及编辑器共享模块。插件间协作使用 SDK 的公开契约。详见[插件改造大纲](../datavisool-doc/一切皆插件改造大纲.md)和[应用插件开发](../docs/zh-cn/develop/app_plugins.md)。

## 4. 数据流与状态管理 (Data Flow)

### 4.1 状态管理 (MobX)

设计器相关代码位于 `src/plugins/`。`designer-model` 提供设计器模型，`designer-session` 管理当前编辑会话，`designer-runtime` 创建项目运行环境。图层面板的状态见 `editor-layers/EditorLayersState.ts`。

### 4.2 数据持久化
- **本地快照** 每 5 分钟在当前浏览器保存一次，最多保留 10 条。主动保存项目会写入服务器。
- **项目文件**: 保存为 JSON 格式，包含画布配置、组件树 (Layer) 和蓝图逻辑 (Blueprint)。

## 5. 核心功能特性 (Key Features)

1.  **Monorepo 架构**: 模块解耦，便于维护和复用。
2.  **可视化拖拽**: 自由布局，支持成组、锁定、快捷键操作。
3.  **蓝图交互**: 节点式逻辑编排，支持复杂业务场景。
4.  **多源数据**: 支持静态 JSON、API、WebSocket、MQTT。
5.  **插件化组件**: 组件结构标准化，易于扩展。

## 6. 开发指南 (Development Guide)

### 环境准备
- Node.js (推荐 LTS)
- pnpm、JDK 17、Maven 和 MySQL（默认 `dev` 配置）

### 安装与启动

1. **安装依赖** (在根目录执行):
   ```bash
   pnpm install
   ```

2. **启动开发环境**:
   先按[源码开发启动](../docs/zh-cn/start.md)设置隔离的开发数据库和 `DB_PASSWORD`。全新数据库还需设置 `DATAVISOOL_ADMIN_PASSWORD` 用于首次创建 `admin`。先启动后端，再启动 Vite。后者将 `/api/**` 和 `/static/**` 代理到后端。
   ```bash
   # 1) 启动后端（需要 JDK 17 和可用的数据源配置）
   cd datavisool-server
   mvn -pl datavisool-common -am install -DskipTests
   mvn -f datavisool-service/pom.xml spring-boot:run

   # 2) 新开终端启动前端 Vite
   # 在项目根目录运行
   pnpm -F datavisool-app dev
   ```

   如果本地 `datavisool-service` 不是运行在 `http://127.0.0.1:8080`，可以在启动前端前临时指定：
   ```bash
   DATAVISOOL_SERVER_DEV_TARGET=http://127.0.0.1:18080 pnpm -F datavisool-app dev
   ```

3. **构建项目**:
   ```bash
   pnpm -F datavisool-app build
   ```

   共享 SDK 或 UI 版本调整后，可运行以下命令检查 Web 相关行为并执行生产构建：

   ```bash
   pnpm --filter datavisool-app verify:shared
   ```

   在仓库根目录运行 `pnpm check:packages` 和 `pnpm test:package-artifacts`，分别检查共享包边界与发布产物。双端验证可使用 `pnpm verify:shared:both /path/to/DataVisool-Desktop`。

   生产部署不再单独发布前端静态站点。前端产物会在 `datavisool-service` Maven 打包阶段自动并入后端 jar，由同一个服务对外提供。
