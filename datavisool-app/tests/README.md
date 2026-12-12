# 前端自动化测试

前端使用 Playwright 驱动浏览器，测试文件放在 `tests/e2e/`。首次运行前，在项目根目录安装依赖和 Chromium：

```sh
pnpm install
pnpm -F datavisool-app exec playwright install chromium
```

在项目根目录运行 `pnpm test`；浏览器默认在后台无界面运行，测试会自动启动前端开发服务器，并在完成后关闭。使用 `pnpm -F datavisool-app test:ui` 可以打开 Playwright 的交互界面。默认用 Playwright 安装的 Chromium；如果已安装 Google Chrome，也可以使用 `PLAYWRIGHT_BROWSER_CHANNEL=chrome pnpm test`。

登录页的输入、服务条款和布局测试不依赖后端或账号。涉及登录和数据操作的测试需要准备独立测试环境。

`tests/e2e/login-backend.spec.ts` 需要独立测试后端，并通过 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME` 和 `DATAVISOOL_E2E_PASSWORD` 环境变量提供地址和账号；缺少任一变量时自动跳过。避免使用生产环境或将凭据写入代码。真实后端测试关闭 Playwright 追踪、截图和录像。用例覆盖账号菜单的悬停、点击和键盘操作，退出后令牌失效、共用会话的另一标签页刷新后项目请求被拒绝，以及同一账号的独立登录继续有效。另验证退出请求合并及模拟服务端错误后的真实重试。

`tests/component/` 和 `tests/setup/` 是原 Vitest 测试，保留供迁移参考；它们不会被 Playwright 执行，不能视为已通过。后端和构建脚本测试不受此变更影响。

`verify:shared` 运行 Playwright 测试和前端生产构建。测试服务器启动前会自动构建工作区依赖。共享包的发布产物可在根目录用 `pnpm test:package-artifacts` 验证。

`pnpm -F datavisool-app test:plugin-sdk` 验证独立插件通过 SDK 共享服务类型、由 Visloom 激活和停用。

画布适配插件的浏览器用例位于 `tests/e2e/screen-fit.spec.ts`，可用 `pnpm -F datavisool-app exec playwright test tests/e2e/screen-fit.spec.ts --workers=1` 运行。用例使用独立插件测试页面，不依赖后端，覆盖四种适配模式、窗口变化、懒加载与停用后的页面恢复。

可用 `DATAVISOOL_E2E_WORKERS` 指定正整数形式的浏览器工作进程数，未设置时沿用 Playwright 默认值。双端共享验证同样读取此配置，例如 `DATAVISOOL_E2E_WORKERS=1 pnpm run verify:shared:both /path/to/DataVisool-Desktop` 会串行执行 Web 浏览器用例。

主编辑器输入的模拟接口检查位于 `editor-clipboard.spec.ts` 和 `editor-input-lifecycle.spec.ts`，覆盖原生复制粘贴、逐次撤销、输入框编辑、切换项目后的监听及按住临时抓手时停用快捷键。插件暂停、取消停用和晚到视图效果的纯生命周期检查可在仓库根目录运行 `node --test datavisool-app/scripts/editor-input-lifecycle.test.mjs`；这部分不需要后端或浏览器。 宿主配置面板的部分登记、乱序撤回和运行时停止检查可在 SDK 构建后运行 `node --test datavisool-app/scripts/host-config-panels.test.mjs`。

控制台用例位于 `tests/e2e/console-dashboard.spec.ts`，可用 `pnpm -F datavisool-app exec playwright test tests/e2e/console-dashboard.spec.ts` 单独运行。测试拦截接口并使用虚构数据，不读写真实项目；它验证前端表现及请求，不代替真实后端联调。布局用例会保存浏览器截图到 `test-results/`。

`tests/e2e/console-backend.spec.ts` 使用真实后端创建并逻辑删除一个测试项目，要求独立且初始无项目的测试数据库；除登录测试的三个环境变量外，还需设置 `DATAVISOOL_E2E_ALLOW_WRITES=isolated`，未设置时跳过。请勿指向现有业务数据库。

`tests/e2e/console-resources-backend.spec.ts` 还会上传 `测试资源/` 中的文件、创建资源和发布记录，并临时写入数据库全零时间；只允许使用本机、全新且名称以 `datavisool_console_test_` 开头的独立测试库。除上述登录与隔离开关外，还需配置 `DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_PASSWORD` 和 `DATAVISOOL_TEST_SERVER_LOG`（临时后端日志路径），可选配置 `DATAVISOOL_TEST_MYSQL_BINARY` 和 `DATAVISOOL_TEST_MYSQL_CLI_PORT`（默认 3306）。测试会核对异常时间的警告日志；用例不自动删除资源，测试完成后需清理整个隔离测试环境。

`tests/e2e/project-management-backend.spec.ts` 测试项目列表的显示、创建、搜索、分页、重命名、复制、删除和各操作入口，并直接核对数据库。需要本机独立后端、上述登录环境变量和隔离写入开关，以及名称以 `datavisool_project_test_` 开头的独立 MySQL 测试库（通过 `DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_PASSWORD` 提供，可选 `DATAVISOOL_TEST_MYSQL_BINARY`）。测试会创建、修改和删除项目，结束后需清理整个隔离环境；创建和重命名失败场景使用模拟响应，创建重试使用真实后端。测试结果见项目管理测试报告。

在 `datavisool-app` 下运行 `pnpm exec playwright test database-management- --workers=1`。真实后端用例需要本机隔离后端、上述登录变量、`DATAVISOOL_E2E_ALLOW_WRITES=isolated` 和 `DATAVISOOL_TEST_MYSQL_PASSWORD`。`DATAVISOOL_TEST_MYSQL_DATABASE` 必须是以 `datavisool_datasource_test_` 开头的独立元库名。元库客户端可用 `DATAVISOOL_TEST_MYSQL_BINARY`、`DATAVISOOL_TEST_MYSQL_USER` 指定，默认用本机 `mysql` 和 `root`。

搜索归属用例使用系统管理员创建临时普通账号，检查类型和描述搜索结果，并在结束后回收账号。

`database-management-connections.spec.ts` 还读取 `DATAVISOOL_TEST_TARGETS` 指向的本地 JSON 数组。每项提供 `label`、页面类型 `type`、本机地址 `host`、`port`、`database`、`user`、`password`、JDBC 地址 `url`，以及只读查询 `probeSql` 和首行首列的预期值 `probeValue`。MySQL 8.0 可附 `probeCall` 验证只读存储过程。Oracle 可附使用同一测试密码的有效 `longUser` 验证长用户名。要验证数据库更换、草稿修改和删除对已发布大屏的影响，在同一 MySQL 实例提供两个独立只读数据库，使用同一条返回单个文本值的 `probeSql` 和不同的 `probeValue`。连接用例直查元库的端口由 `DATAVISOOL_TEST_MYSQL_CLI_PORT` 指定，默认 3306。将带凭据的配置放在仓库外，限当前用户读取。测试结束后清理本次使用的隔离数据库和临时凭据。

控制台另有固定时间、模拟数据的 1440 像素 Chromium 截图对比，基线保存在 `tests/e2e/console-dashboard.spec.ts-snapshots/`。本次基线在 macOS 生成，跨系统运行需建立并核验对应平台的基线。

应用插件和手册可用 `pnpm -F datavisool-app exec playwright test tests/e2e/user-guide.spec.ts tests/e2e/plugin-management.spec.ts tests/e2e/workbench-management-views.spec.ts --workers=1` 验证。插件安装、更新和卸载的联调用例需要独立测试后端。仅在隔离环境设置 `DATAVISOOL_SERVER_DEV_TARGET`（本机 HTTP 地址）、`DATAVISOOL_E2E_USERNAME`（默认 `admin`）、`DATAVISOOL_E2E_PASSWORD` 和 `DATAVISOOL_E2E_ALLOW_WRITES=isolated`。未配置时该用例跳过。构建工作区共享包后，可从仓库根目录执行 `node --test script/verification/plugin-package.test.mjs` 验证 ZIP 样例及四种 CLI 模板。

页面测试报告和截图保存在项目根目录的 `测试报告/<页面名称>/`。根据实际结果整理报告，以 `# <页面名称>测试报告` 为标题，依次写 `## 测了哪些内容`、`## 哪些通过了`、`## 哪些没通过`。把测试日期、环境和范围写在第一节，只记录实际验证的操作、显示和数据。全部通过时，最后一节只写“无”。本地详细规则位于 `测试报告/测试报告内容规则.md`。测试命令不会自动生成这份报告。

字体管理的模拟接口和布局用例位于 `tests/e2e/font-management.spec.ts`；真实后端用例位于 `tests/e2e/font-management-backend.spec.ts`。在 `datavisool-app` 下运行 `pnpm exec playwright test font-management --workers=1`。真实后端用例要求本机独立后端、全新且名称以 `datavisool_font_test_` 开头的 MySQL 测试库、专用的 `datavisool-font-e2e-` 前缀 Docker 容器和独立资源目录，设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD`。用例上传并删除字体，且不清理全部测试数据或文件；执行后应清理整个隔离环境。模拟接口用例覆盖上传失败等情况，不代替真实后端验证。页面截图和结果见字体管理测试报告。

动态脚本管理页面用例位于 `tests/e2e/dynamic-script-management-backend.spec.ts`，可用 `pnpm -F datavisool-app exec playwright test tests/e2e/dynamic-script-management-backend.spec.ts --workers=1` 运行。必须使用本机独立后端、全新且以 `datavisool_script_test_` 开头的数据库、以 `datavisool-script-e2e-` 开头的专用 MySQL Docker 容器和独立资源目录，并设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD`。每个用例会删除该隔离库中用户 ID 为 1 的全部动态脚本记录，创建文件也不会自动全部清理；结束后必须清理整个隔离环境。部分异常响应使用模拟，其余连接真实后端。页面结果见动态脚本管理测试报告。

视频管理页面用例位于 `tests/e2e/video-management-backend.spec.ts`，可用 `pnpm -F datavisool-app exec playwright test tests/e2e/video-management-backend.spec.ts --workers=1` 运行。必须使用本机独立后端、全新且以 `datavisool_video_test_` 开头的数据库、以 `datavisool-video-e2e-` 开头的专用 MySQL Docker 容器和独立视频资源目录，并设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD`。每个用例会删除该隔离库中用户 ID 为 1 的全部视频记录；用例生成的视频文件不会自动全部清理，结束后必须清理整个隔离环境。部分异常响应使用模拟，其余连接真实后端。页面结果见视频管理测试报告。

3D 模型管理页面用例位于 `tests/e2e/model-management-backend.spec.ts`，可用 `pnpm -F datavisool-app exec playwright test tests/e2e/model-management-backend.spec.ts --workers=1` 运行。必须使用本机独立后端、全新且以 `datavisool_model_test_` 开头的数据库、以 `datavisool-model-e2e-` 开头的专用 MySQL Docker 容器和独立模型资源目录，并设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD`。每个用例会删除该隔离库中用户 ID 为 1 的全部模型记录；上传和解压生成的文件不会自动全部清理，结束后必须清理整个隔离环境。部分异常响应使用模拟，其余连接真实后端。页面结果见 3D 模型管理测试报告。

服务器组件管理页面用例位于 `tests/e2e/remote-component-management-backend.spec.ts`，可用 `pnpm -F datavisool-app exec playwright test tests/e2e/remote-component-management-backend.spec.ts --workers=1` 运行。必须使用本机独立后端、全新且以 `datavisool_remote_test_` 开头的数据库、以 `datavisool-remote-e2e-` 开头的专用 MySQL Docker 容器和独立组件资源目录，并设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD`。每个用例会删除隔离库中用户 ID 为 1 的全部服务器组件及文档索引记录；测试文件不会自动全部清理，结束后须清理整个隔离环境。部分异常响应用模拟，其余连接真实后端。页面结果见服务器组件管理测试报告。

AI 模型管理页面用例位于 `tests/e2e/ai-model-management-backend.spec.ts`，可用 `pnpm -F datavisool-app exec playwright test tests/e2e/ai-model-management-backend.spec.ts --workers=1` 运行。必须使用本机独立后端、名称以 `datavisool_aimodel_test_` 开头的全新隔离数据库、以 `datavisool-aimodel-e2e-` 开头的专用 MySQL Docker 容器和独立资源目录，并设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD`。每个用例会删除隔离库中用户 ID 为 1 的全部 AI 模型配置；测试只使用虚构 API Key，不调用外部 AI 服务。部分错误响应使用模拟，其余连接真实后端。结束后须清理整个隔离环境，页面结果见 AI 模型管理测试报告。

用户管理页面的真实后端测试位于 `tests/e2e/user-management-backend.spec.ts`，可运行 `pnpm -F datavisool-app exec playwright test tests/e2e/user-management-backend.spec.ts --workers=1`。必须使用本机独立后端、名称以 `datavisool_user_test_` 开头的全新隔离 MySQL 数据库、以 `datavisool-user-e2e-` 开头的专用容器和独立资源目录，设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD`。每个用例会删除隔离库中除用户 ID 为 1 之外的全部用户、认证和用户角色数据；不得连接现有业务库，结束后须清理整个隔离环境。部分失败响应使用模拟，其余操作连接真实后端。页面截图和结果见用户管理测试报告。

设置页面用例位于 `tests/e2e/setting-backend.spec.ts`，可运行 `pnpm -F datavisool-app exec playwright test tests/e2e/setting-backend.spec.ts --workers=1`。必须使用本机独立后端、名称以 `datavisool_setting_test_` 开头的全新隔离 MySQL 数据库、以 `datavisool-setting-e2e-` 开头的专用容器及以 `/private/tmp/datavisool-setting-e2e-` 开头的独立资源目录，并设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME=admin`、`DATAVISOOL_E2E_PASSWORD=UserE2e123!`（仅供隔离环境）、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD` 和 `DATAVISOOL_TEST_RESOURCE_ROOT`。每个用例会重置隔离库中管理员资料和密码、删除其他用户及更新跳过记录，并删除独立目录下的品牌图片；不得连接现有业务库或资源目录。部分失败响应使用模拟，其余操作连接真实后端；完成后须清理整个隔离环境。页面截图和结果见设置测试报告。

帮助页面真实后端用例位于 `tests/e2e/help-backend.spec.ts`。在项目根目录运行 `pnpm -F datavisool-app exec playwright test tests/e2e/help-backend.spec.ts --workers=1`，需设置本机隔离后端 `DATAVISOOL_SERVER_DEV_TARGET`、管理员账号 `DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`，以及以 `datavisool_help_test_` 开头的独立 MySQL 数据库名 `DATAVISOOL_TEST_MYSQL_DATABASE` 和以 `datavisool-help-e2e-` 开头的专用容器名 `DATAVISOOL_TEST_MYSQL_CONTAINER`。普通用户用例会通过真实后端创建测试账号，不自动删除；禁止连接业务数据库，结束后须清理整个隔离环境。视频目标由浏览器拦截为本地测试响应，不访问第三方网站。默认测试覆盖内置文档入口；外部文档入口可另设 `DATAVISOOL_HELP_GUIDE_MODE=external` 和 `VITE_USER_GUIDE_URL=https://guide.example.test/help/?source=e2e`，再使用 `--grep '外部文档配置'` 单独运行，目标同样被拦截。页面截图和结果见帮助测试报告。

编辑器组件库的真实后端用例位于 `tests/e2e/component-library-backend.spec.ts`，在 `datavisool-app` 下运行 `pnpm exec playwright test tests/e2e/component-library-backend.spec.ts --workers=1`。必须使用本机独立后端、名称以 `datavisool_component_test_` 开头的全新 MySQL 测试库、以 `datavisool-component-e2e-` 开头的专用容器和独立资源目录，并设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`、`DATAVISOOL_TEST_MYSQL_PASSWORD`。用例强制使用无界面 Chromium，会创建测试项目、上传测试服务器组件，并在每个用例开始时删除隔离库中本套用例指定名称的服务器组件记录。外部网络请求会被阻断，结束后须清理整个隔离环境。页面截图和结果见编辑器组件库测试报告。

编辑器左侧资源库、图层、模板库、全局变量、子项目和 AI 驱动的 Playwright 用例分别位于 `tests/e2e/editor-*-backend.spec.ts`，公共环境代码位于 `tests/e2e/editor-dock/support.ts`；`editor-dock-inventory.spec.ts` 和 `editor-dock-i18n.spec.ts` 分别检查六个入口的显示和英文静态文案。在 `datavisool-app` 目录运行：

```sh
pnpm exec playwright test 'tests/e2e/editor-(dock-inventory|dock-i18n|resource-library-backend|layers-backend|templates-backend|variables-backend|subprojects-backend|ai-driven-backend|ai-canvas-backend).spec.ts' --workers=1
```

必须使用本机独立后端、名称以 `datavisool_dock_test_` 开头的独立 MySQL 库、以 `datavisool-dock-e2e-` 开头的专用 Docker 容器和独立资源目录；设置 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`、`DATAVISOOL_TEST_MYSQL_DATABASE`、`DATAVISOOL_TEST_MYSQL_CONTAINER`。数据库数据源和超过 100 条视频的用例还需要 `DATAVISOOL_TEST_MYSQL_PASSWORD`；数据库数据源用例还需 `DATAVISOOL_TEST_MYSQL_PORT` 指向该隔离 MySQL 对外端口，缺少时这些用例会跳过。用例会创建项目、图片、视频、模板、数据源、变量、子项目和临时模型配置，并修改 AI 运行设置；视频数量用例会在隔离库中复制并删除其专用测试记录。部分失败响应和模型、API、WebSocket、MQTT 服务由测试本地模拟，其余连接真实后端。浏览器强制后台运行；测试结束后须清理整个隔离环境。已发现的问题及截图见各编辑器页面测试报告，存在失败用例时命令会返回非零状态。

编辑器底部辅助工具、缩放与项目状态的用例位于 `tests/e2e/editor-footer-backend.spec.ts`。在 `datavisool-app` 下运行 `pnpm exec playwright test tests/e2e/editor-footer-backend.spec.ts --workers=1`；测试强制使用无头 Chromium。需要设置本机独立后端 `DATAVISOOL_SERVER_DEV_TARGET`、`DATAVISOOL_E2E_USERNAME`、`DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`，以及以 `datavisool_dock_test_` 开头的独立 MySQL 测试库名 `DATAVISOOL_TEST_MYSQL_DATABASE` 和以 `datavisool-dock-e2e-` 开头的专用容器名 `DATAVISOOL_TEST_MYSQL_CONTAINER`。用例会创建并保存测试项目、子项目和组件；仅在隔离环境运行并在结束后清理环境。页面截图及结果见编辑器底部工具栏测试报告。

编辑器顶部工具栏真实后端用例位于 `tests/e2e/editor-toolbar-backend.spec.ts`，在 `datavisool-app` 下运行 `pnpm exec playwright test tests/e2e/editor-toolbar-backend.spec.ts --workers=1`。必须使用本机独立后端 `DATAVISOOL_SERVER_DEV_TARGET`、隔离账号 `DATAVISOOL_E2E_USERNAME` 和 `DATAVISOOL_E2E_PASSWORD`、`DATAVISOOL_E2E_ALLOW_WRITES=isolated`，以及以 `datavisool_dock_test_` 开头的独立 MySQL 测试库 `DATAVISOOL_TEST_MYSQL_DATABASE` 和以 `datavisool-dock-e2e-` 开头的专用容器 `DATAVISOOL_TEST_MYSQL_CONTAINER`。测试强制无头运行，会创建项目、组件、蓝图页面及主题，并修改隔离账号的快捷键后恢复；部分保存失败场景使用模拟响应。也可为顶部工具栏用例使用独立本机 MySQL：设置 `DATAVISOOL_TEST_MYSQL_LOCAL=isolated`、`DATAVISOOL_TEST_MYSQL_PORT`、以 `datavisool_dock_test_toolbar_` 开头的库名，以及以 `/private/tmp/datavisool-toolbar-local-` 开头的专用目录 `DATAVISOOL_TEST_RESOURCE_ROOT`，后端必须连接该实例。不得连接业务数据，测试结束后需清理隔离环境。测试结果和截图见编辑器顶部工具栏测试报告。

上述本机 MySQL 配置也适用于 `editor-publish-backend.spec.ts` 和 `editor-project-transfer-backend.spec.ts`。项目包往返用例会在 Playwright 输出目录保存实际下载的 ZIP，并导入隔离库中的另一个测试项目。本机 MySQL 模式的截图也保存在 Playwright 输出目录。数据库变量用例另需设置 `DATAVISOOL_TEST_MYSQL_PASSWORD`，可通过 `DATAVISOOL_TEST_MYSQL_USER` 和 `DATAVISOOL_TEST_MYSQL_BINARY` 指定只读测试账号和客户端。本机百条视频用例使用单独的 `DATAVISOOL_TEST_VIDEO_MYSQL_USER`、`DATAVISOOL_TEST_VIDEO_MYSQL_PASSWORD`，该账号只需隔离库 `video` 表的 `SELECT`、`INSERT`、`DELETE` 权限。运行 AI 画布用例时，将后端的 `DATAVISOOL_COMPONENT_DOCS_ROOT` 指向构建生成的组件文档目录，使用 `--workers=1` 避免同一账号的模型配置互相影响。

`editor-scene-isolation-backend.spec.ts` 和 `editor-canvas-repair-backend.spec.ts` 也使用上述隔离环境，分别验证场景数据与异步草稿隔离，以及损坏图层链路的修复、撤销重做和保存重开。`component-library-backend.spec.ts` 除原有 Docker 配置外也支持此本机环境；还需单独设置 `DATAVISOOL_TEST_COMPONENT_MYSQL_USER` 和 `DATAVISOOL_TEST_COMPONENT_MYSQL_PASSWORD`，供每项测试清理三个固定 E2E 组件记录，账号只需隔离库 `remote_component` 表的 `SELECT`、`DELETE` 权限。此账号与变量数据库数据源的只读账号分开配置，本机模式截图保存在 Playwright 输出目录。

## 生命周期用例

| 阶段 | 用例 | 验证内容 |
| --- | --- | --- |
| 部署与恢复 | `deployment-lifecycle-backend.spec.ts` | 从真实发布产物登录并核对原项目、图片和发布链接。覆盖常规 ZIP 启停、Docker app 容器重建和外部 MySQL 重连，以及迁移失败后的冷备恢复和重新升级。参见[常规 ZIP 和 Docker app 验收](../../script/build/README.md#发布包验收)。 |
| 账号与会话 | `account-ownership-backend.spec.ts`、`login-backend.spec.ts` | 访客、普通用户、所有者和系统管理员的权限，退出后会话失效，编辑中失效后重新登录，主项目与子项目并行保存，同一项目并发保存后读回完整快照。 |
| 应用插件 | `plugin-management.spec.ts`、`app-plugin-package-lifecycle-backend.spec.ts` | 在真实部署上传脚手架生成的插件 ZIP。检查图片标识、启停、依赖、升级后旧发布会话读取旧分块、新会话加载新版、入口和激活错误、停用响应丢失后的状态校正、管理权限及卸载所有版本。 |
| 数据资源 | `account-ownership-backend.spec.ts`、`api-management-backend.spec.ts`、`database-management-connections.spec.ts` | 公共 API 管理及真实持久化，字体、视频、3D 模型、脚本和图片的归属，混合视频与模型删除请求，以及真实 JDBC 连接。公共 API 的外部响应由测试提供。 |
| 项目动态脚本 | `project-dynamic-scripts-backend.spec.ts` | 从项目设置上传、替换、改名和删除脚本，验证项目与全局范围、末页回退、失败重试，以及编辑器、预览和匿名发布页的真实执行。检查已发布文件的保留、未引用文件的清理和并发替换，CDN 响应由测试提供。 |
| 项目复制与封面 | `project-cover-backend.spec.ts` | 从子项目保存主项目封面，核对取消、移除、WebP 解码与真实列表显示。复制后分别替换封面并核对旧文件引用。用实际 MySQL 写入错误验证原封面保留、新文件回滚及重试，另覆盖重复复制和删除失败重试。 |
| 项目与组件 | `editor-component-roundtrip-backend.spec.ts`、`editor-interactive-controls-backend.spec.ts`、`editor-spatial-components-backend.spec.ts` | 按组件库目录逐项添加、修改宽度和名称、撤销重做、保存重开、预览和发布。另验证图表数据、表单控件事件、视频换源。地图用例验证编辑时视角和交互立即更新、旧项目组合筛选、动态点位恢复、地形、已保存区域定位及高德脚本刷新。3D 用例向真实后端上传 OBJ、FBX、GLB、glTF 和 ZIP 模型，验证材质、无顶点法线的白模、地址修正后重新绘制、缩放、居中、骨骼动画实例隔离、动画开关和播放速度。 |
| 项目保存与恢复 | `editor-autosave-backend.spec.ts`、`editor-subprojects-backend.spec.ts` | 模拟保存请求断网与 HTTP 错误，其余请求访问隔离后端。验证子项目紧急备份、慢速重开后的恢复提示、状态按钮重试、最近十份定时快照、同一项目的两个标签页并行保存、写入中止后的恢复，以及取消恢复、旧格式兼容、快照损坏后重新选择和 IndexedDB 不可用时的兼容存储。 |
| AI 任务恢复 | `editor-ai-task-recovery-backend.spec.ts` | 本机模型服务提供流式响应，任务、历史和预算写入真实隔离后端。验证提交响应丢失后的幂等重试、刷新后接回原运行，以及历史页实时显示预算耗尽、校验累计上限、从原画布继续同一轮并继承用量和已完成的工具结果。另验证应用进程意外退出后，在新浏览器会话从已校验的画布产物继续，确认、保存并发布。 |
| 项目包迁移 | `editor-project-transfer-backend.spec.ts`、`editor-project-resource-transfer-backend.spec.ts`、`editor-project-import-rollback-backend.spec.ts` | 真实明文包往返，导入期间排队保存，子项目单独导出，切换项目后的旧对话框及文件选择。跨实例加密导入覆盖口令校验、图片与子项目恢复、继续编辑和匿名发布。公共 API 与数据库迁移覆盖强制加密、取消风险确认、数据库显示名称、等价连接复用和真实查询。资源迁移核对同名字体重绑、视频和封面、多文件模型、服务器组件附件及项目脚本，并在目标实例预览和匿名发布中验证加载。回滚用例在主画布保存时触发真实 MySQL 写入错误，核对新记录和文件已清理、原项目和旧发布可用，并用同一个包重试和增量发布。 |
| 蓝图编辑 | `editor-blueprint-roundtrip-backend.spec.ts` | 在空项目拖入节点、连线并配置条件脚本和弹框，核对重复连线、撤销重做、切换节点或页面后的脚本存储，以及页签取消删除和确认删除。重新打开项目核对连线，并在预览和匿名发布中触发两条分支。 |
| 发布管理 | `release-management-backend.spec.ts` | 用真实发布记录验证搜索、换页、卡片与列表的选择、批量删除及末页回退。使用受控失败响应验证删除和保存可重试，并模拟发布状态已保存但响应丢失。核对加密发布修改名称和有效期后原密码仍可使用，以及未被删除的访客链接仍可访问。 |
| 发布与运行 | `editor-publish-backend.spec.ts`、`designer-runtime.spec.ts`、`editor-live-transports-backend.spec.ts`、`editor-secure-transports-backend.spec.ts` | 普通及密码保护访问、密码更新、停用、重新启用、过期续期、删除、覆盖及增量发布。覆盖发布向原链接加入多级大屏引用，从属性面板改绑后增量发布，核对旧版本和独立发布的内容。组合发布续期后验证主画布及引用画布恢复，删除指定版本后继续访问另一版本。模拟用例检查断线、迟到消息和定时器清理。真实连接用例检查 WebSocket 子协议及蓝图双向收发、HTTP 跨域轮询及公共 API 的发布版本，还有 MQTT 多主题、鉴权、保留消息和 Broker 重启。HTTPS 发布页用例检查密码验证后的 WSS 连接、MQTT over WSS 重连、蓝图重复订阅时的消息投递，以及未受信任的 HTTPS 接口证书。 |
| 键盘与重复操作 | `workspace-navigation-backend.spec.ts` | 工作台窄屏下拉菜单、蓝图页签焦点、反复进出编辑器和蓝图。切换耗时保存在 Playwright 附件中。 |

部署验收以外的新增真实后端用例可使用上述独立编辑器面板测试库。到期用例需要对专用库中当次创建的发布记录设置时间；测试连接需能更新该记录。`DATAVISOOL_E2E_APP_URL` 可指向本机已经启动的隔离生产构建，填写与 `DATAVISOOL_SERVER_DEV_TARGET` 相同的地址。设置后 Playwright 直接访问该构建。`designer-runtime.spec.ts` 使用 Vite 源码入口测试插件生命周期，运行时沿用默认开发服务器。

`editor-ai-canvas-backend.spec.ts` 检查 AI 画布工具的源码按需加载，`editor-ai-late-workspace-isolation.spec.ts` 从源码入口读取当前工作空间。`editor-template-backend.spec.ts` 中，弹窗遮挡时修改选区和停用模板插件的用例也需要源码入口。执行这些用例时沿用默认 Vite 开发服务器，并保持隔离后端配置。AI 任务恢复用例支持开发服务器和隔离生产构建。

AI 进程重启用例使用独立的本机 MySQL 测试库（`datavisool_dock_test_toolbar_ai_restart_` 前缀），以及 `/private/tmp/datavisool-toolbar-local-ai-restart-` 前缀的资源目录。按本机隔离模式配置账号和数据库连接，设置 `JAVA_HOME`、`DATAVISOOL_TEST_AI_RESTART_JAR` 和 `DATAVISOOL_COMPONENT_DOCS_ROOT`。将 `DATAVISOOL_SERVER_DEV_TARGET` 与 `DATAVISOOL_E2E_APP_URL` 指向同一个未占用的 `127.0.0.1` 端口。用例自行管理两个先后启动的 JVM，确认第一个进程退出后只将该测试任务的租约设为过期，再等待应用自身将其标记为中断。

```sh
pnpm -F datavisool-app exec playwright test editor-ai-task-recovery-backend.spec.ts --grep 'AI 服务进程重启' --workers=1
```

```sh
pnpm -F datavisool-app exec playwright test \
  account-ownership-backend.spec.ts api-management-backend.spec.ts \
  editor-component-roundtrip-backend.spec.ts editor-interactive-controls-backend.spec.ts \
  editor-ai-task-recovery-backend.spec.ts \
  editor-publish-backend.spec.ts workspace-navigation-backend.spec.ts editor-spatial-components-backend.spec.ts \
  editor-autosave-backend.spec.ts editor-blueprint-roundtrip-backend.spec.ts app-plugin-package-lifecycle-backend.spec.ts \
  editor-project-transfer-backend.spec.ts editor-project-resource-transfer-backend.spec.ts \
  editor-project-import-rollback-backend.spec.ts
```

跨实例迁移需要在不同环回端口启动两个实例，各自使用独立 MySQL 库和资源目录。维持上述源实例配置，设置 `DATAVISOOL_E2E_TRANSFER_TARGET_URL`、`DATAVISOOL_TEST_TRANSFER_MYSQL_DATABASE`（以 `datavisool_dock_test_transfer_` 开头）、`DATAVISOOL_E2E_TRANSFER_USERNAME` 和 `DATAVISOOL_E2E_TRANSFER_PASSWORD`。缺少目标配置时跳过跨实例用例，单实例仍可验证明文包往返、子项目导出和切换项目。

公共 API 与数据库迁移用例会在本机启动带请求头校验的 HTTP 服务。另在 `DATAVISOOL_TEST_MYSQL_PORT` 对应的隔离 MySQL 中准备以 `datavisool_transfer_data_` 开头的读数库，创建 `transfer_readings(id, reading)` 表并写入 `(1, '跨实例数据库实时读数')`。设置 `DATAVISOOL_TEST_TRANSFER_DATA_DATABASE`、`DATAVISOOL_TEST_TRANSFER_DATA_USER` 和 `DATAVISOOL_TEST_TRANSFER_DATA_PASSWORD`。数据源账号只需对读数表授予 `SELECT`，源实例与目标实例均须能通过本机地址访问该表。

资源迁移用例使用 `测试资源/` 中的字体、视频和封面素材，由测试生成多文件模型、服务器组件包和项目脚本。使用没有全局脚本的隔离源实例，便于核对归档中的脚本作用域。模型绘制断言需要浏览器支持 WebGL2，Linux 容器可通过虚拟显示和 Mesa 软件渲染提供。

导入回滚用例另需本机 MySQL 模式和以 `datavisool_dock_test_transfer_rollback_` 开头的专用目标库。设置 `DATAVISOOL_TEST_TRANSFER_RESOURCE_ROOT` 为目标后端的实际资源目录绝对路径，并设置 `DATAVISOOL_TEST_TRANSFER_MYSQL_USER` 和 `DATAVISOOL_TEST_TRANSFER_MYSQL_PASSWORD`。测试账号仅需在该隔离库读取项目、图片和脚本，并能创建、删除测试触发器和证据表，以及向证据表写入。测试结束会删除触发器和证据表。

```sh
pnpm -F datavisool-app exec playwright test editor-project-transfer-backend.spec.ts \
  editor-project-resource-transfer-backend.spec.ts editor-project-import-rollback-backend.spec.ts --workers=1
```

地图回归使用受控底图、高程瓦片、动态数据和高德 SDK。默认 Carto 底图的联调用例直接请求公开服务，验证编辑器和匿名发布页实际绘制矢量瓦片。可在允许访问 `basemaps.cartocdn.com` 和 `tiles.basemaps.cartocdn.com` 的环境运行。

```sh
DATAVISOOL_E2E_LIVE_MAPS=1 pnpm -F datavisool-app exec playwright test \
  editor-spatial-components-backend.spec.ts --grep '默认 Carto 底图' --workers=1
```

通信联调在专用测试库中真实保存和发布项目。HTTP 和 WebSocket 由测试在本机启动。MQTT 用例可连接 Docker 内的 Mosquitto，测试在环回地址分配端口并在结束时清理容器。蓝图 MQTT 用例检查主题中的有效空格、重复订阅、鉴权失败、保留消息和 Broker 重启后的打开与关闭事件。启用 MQTT 前准备镜像。

```sh
docker pull eclipse-mosquitto:2.0.22
DATAVISOOL_E2E_MQTT_DOCKER=1 pnpm -F datavisool-app exec playwright test \
  editor-live-transports-backend.spec.ts --workers=1
```

HTTPS 用例在隔离的生产构建前启动本机 HTTPS 代理，要求系统有支持 `req -addext` 的 OpenSSL。独立的 Chromium 进程按临时证书的公钥指纹接受测试站点和数据服务的证书。另一张临时证书用于验证浏览器拒绝不受信任的接口。证书只用于当次测试，系统证书设置无需改动。MQTT over WSS 也需要准备上面的 Docker 镜像。

```sh
DATAVISOOL_E2E_APP_URL="$DATAVISOOL_SERVER_DEV_TARGET" DATAVISOOL_E2E_TLS=1 \
  DATAVISOOL_E2E_MQTT_DOCKER=1 pnpm -F datavisool-app exec playwright test \
  editor-secure-transports-backend.spec.ts --workers=1
```

持续并发用例在同一专用测试库准备两个项目。两个写入任务持续保存和覆盖发布，六个独立访客交替读取发布快照。同一快照的文字、图层与画布配置必须对应一个完整版本，耗时分布和实际完成次数保存在 Playwright 附件中。设置 `DATAVISOOL_E2E_SOAK_SECONDS` 后运行。

```sh
DATAVISOOL_E2E_SOAK_SECONDS=180 pnpm -F datavisool-app exec playwright test \
  editor-release-soak-backend.spec.ts --workers=1
```

可通过 `DATAVISOOL_E2E_ENGINE=firefox` 或 `DATAVISOOL_E2E_ENGINE=webkit` 运行选定的跨浏览器流程，先用 Playwright 安装相应浏览器。默认仍为 Chromium。带 Chromium 专用调试协议或平台截图基线的用例按其原配置执行。

```sh
pnpm -F datavisool-app exec playwright install firefox webkit
DATAVISOOL_E2E_ENGINE=webkit pnpm -F datavisool-app exec playwright test \
  workspace-navigation-backend.spec.ts editor-publish-backend.spec.ts login-backend.spec.ts
```
