# 应用插件开发

应用插件可以添加画布组件、工作台页面或服务。用 `datavisool-cli plugin` 创建项目，先在本机调试，再把 ZIP 交给系统管理员安装。

## 创建项目

准备 Node.js 和 pnpm。在 DataVisool 仓库根目录打开 Bash，使用仓库自带的 CLI（`0.3.0`）。下面的命令在仓库旁创建 `sales-chart`，目标目录应尚未存在。后续命令沿用同一个终端。

```bash
pnpm install
pnpm run build:packages
CLI="$PWD/datavisool-cli/bin/index.js"
node "$CLI" --version
node "$CLI" plugin create acme.sales-chart ../sales-chart --template component
cd ../sales-chart
```

| `--template` | 示例 | 验证方法 |
| --- | --- | --- |
| `component` | 销售条形图 | 在设计器中添加组件并查看图表 |
| `service` | 天气查询 | 提供 `acme.weatherQuery`，供天气面板调用 |
| `workbench` | 天气面板 | 在工作台打开面板，配合服务模板查询示例天气 |
| `blank`（默认） | 空白插件 | 从入口函数开始编写自己的功能 |

## 修改插件

- `manifest.json` 保存插件身份和依赖。`id` 是稳定标识，发布新版本时保留它并更新 `version`。`sdk` 声明兼容范围，本例为 `^0.2.0`。升级旧插件前应在目标宿主验证兼容性。
- `requires` 列出激活前必须可用的能力，`runtimeRequires` 列出使用功能时才需要的能力，`provides` 列出本插件提供的能力。三项都填能力 ID，未使用时填 `[]`。
- 在 `src/entry.ts` 中具名导出 `activate(context)`，在这里注册功能。可选的 `deactivate()` 用于停用时清理资源。构建后，清单的 `entry` 指向包内的 `./esm/entry.js`。

## 本机调试

1. 在插件目录运行 `node "$CLI" plugin dev`。服务监听 `127.0.0.1`，默认优先使用端口 `5173`。复制终端实际输出的地址。
2. 在同一台电脑的浏览器中打开 DataVisool，进入[设置](/functions/home/setting.md) ➔ **开发模式**，粘贴到 **本机开发地址** 并点击 **连接**。修改源码后查看重新构建的结果。
3. 连接远端站点时，启动命令加上 `--origin https://dashboard.example.com`，换成实际站点的协议、域名和端口，省略路径。若连接失败，检查浏览器是否允许访问本地网络。
4. 调试仅对当前页面生效。完成后点击 **断开连接**，再在终端按 `Ctrl+C` 停止服务。

## 打包和安装

在插件目录构建并校验 ZIP。以下文件名对应上面的示例，修改 ID 或版本后请相应替换。

```bash
node "$CLI" plugin build
node "$CLI" plugin validate dist/acme.sales-chart-1.0.0.zip
```

将 `dist/<id>-<version>.zip` 交给系统管理员，在[插件管理](/functions/home/plugin_management.md)中上传并检查激活结果。校验命令检查包结构、清单和入口导出，实际功能还要在应用中验证。
