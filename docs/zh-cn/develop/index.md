# 组件开发

开发新的画布组件、工作台页面或服务，先看[应用插件开发](/develop/app_plugins.md)。使用 `datavisool-cli plugin` 创建和打包，在[插件管理](/functions/home/plugin_management.md)中安装。

维护旧版服务器组件时，可继续使用已标记过时的顶层 `create`、`dev` 和 `build` 命令，并在[服务器组件](/functions/home/server_component.md)页面上传。以下说明适用于这类组件。

`创建组件 → 实现定义、控制器和视图 → 本地预览 → 打包 ZIP → Web 上传`

- [使用脚手架开发服务器组件](/develop/develop_pro.md)：创建、预览、构建并上传组件。
- [配置面板与 JSON Schema UI](/develop/ui.md)：用 schema 描述控件，并调用控制器更新组件配置。

当前模板依赖 `@datavisool/sdk`，不再使用旧版 `light-chaser-interface`、`light-chaser-types`、`light-chaser-ui` 或 `light-chaser-util`。若需要 JSON Schema 配置面板，当前 Web 宿主支持 `@datavisool/ui/schema` 的 `DatavisoolGUI`；加入该 UI 开发依赖的方式见[配置面板与 JSON Schema UI](/develop/ui.md)。
