<!-- Licensed under the DataVisool License. See the LICENSE file distributed with this software. -->
# DataVisool Web Docker app 部署说明

本发布包包含应用镜像 `{{IMAGE}}`，版本 `{{VERSION}}`，目标平台 `{{PLATFORM}}`（架构 `{{ARCHITECTURE}}`）。`amd64` 适用于 x86_64 Intel/AMD 服务器；`arm64` 适用于 ARM64 服务器。服务器架构必须匹配本包。

部署机需要 Docker Engine 或 Docker Desktop 的 Linux 容器引擎，以及 Docker Compose v2.20+。部署不需要 Node.js、Java 或 JDK。应用连接已有的 MySQL 8.0、PostgreSQL 或 SQL Server。请预先创建数据库和账号，并允许应用容器访问。

## 提示语言 / Prompt language

启动脚本根据系统语言自动选择中文或英文；其他语言默认显示中文。可在启动前设置 `DATAVISOOL_LANG=zh-CN` 或 `DATAVISOOL_LANG=en-US` 覆盖自动选择。Linux/macOS 示例：`DATAVISOOL_LANG=en-US ./deploy_linux.sh`；Windows CMD 示例：`set DATAVISOOL_LANG=en-US`，然后运行 `deploy_windows.cmd`。应用、数据库和 Docker 自身输出的日志不受此设置控制。

The launcher selects Chinese or English from the system language and falls back to Chinese. Set `DATAVISOOL_LANG=zh-CN` or `DATAVISOOL_LANG=en-US` to override it. On Linux/macOS, run `DATAVISOOL_LANG=en-US ./deploy_linux.sh`; in Windows CMD, run `set DATAVISOOL_LANG=en-US` before `deploy_windows.cmd`. Application, database and Docker logs are not translated by this setting.

## 升级提醒

从 `2026.11.0` 升级需要停机。全新部署可跳过本节。Docker 启动脚本不提供一键备份或升级，`--restart` 只重启当前版本。

1. **核对发布有效期。** 新版将 0 天和负数视为永久有效，请提前停用不应继续开放的大屏。
2. **停机备份。** 用旧包的 `--stop` 停止应用容器，同时备份外部数据库和宿主机发布目录（含 `.env`、`config/`、`resource/`、`run/` 和 `.datavisool-deployment`）。新版容器须沿用原数据库和数据挂载。
3. **检查素材地址。** 若项目用完整网址引用本站素材，在 `config/application.yml` 中设置 `datavisool.assets.legacy-origins`，如 `https://old.example.com:8443`，多个来源用英文逗号分隔。取消 Nginx 对用户文件目录的直接映射，清除 CDN 旧缓存。
4. **首次只启动一个新版实例。** 保持 `datavisool.migration.enable: true`。系统会自动升级数据库并核对素材。若因缺少文件、归属冲突或脚本直连私有素材而中止，请按日志修复后重启。回退时须一起恢复原程序、配置、数据库和文件。

**恢复访问前**，刷新编辑器，用原链接验证公开和加密大屏的有效期、密码及素材加载情况。

- 个人素材直链需要登录，对外请分享大屏发布链接。脚本动态加载本地图片、视频或模型时，请在 `canvasManager.assetDependencies` 中声明素材并使用系统提供的地址。仍被引用的文件会保留，自动清理默认关闭。
- 在 **AI 模型管理** 中核对默认型号并点击 **测试连接**。OpenAI 改用 Responses API，仅支持 Chat Completions 的网关请新建 **OpenAI 兼容** 连接。
- **插件管理** 仅列出已安装的外部插件，内置插件仍随应用加载。

## 启动

解压发布包后，在包根目录运行对应系统入口：Linux 执行 `./deploy_linux.sh`，macOS 执行 `./deploy_macos.command`，Windows 双击 `deploy_windows.cmd`。Windows 和 macOS 使用 Docker Desktop 的 Linux 容器模式。

首次启动会在包根目录创建 `.env`。打开应用地址，在浏览器选择语言和数据库类型，测试连接后确认初始化。MySQL 默认端口为 `3306`，PostgreSQL 为 `5432`，SQL Server 为 `1433`。数据库主机须能从容器内访问。数据库在宿主机时，可以填写 `host.docker.internal`。空库通过引导创建 `admin`，已有 DataVisool 数据库沿用现有账号。

使用 SQL Server 2019 或 2022 时，请预先建库，使用 SQL Server 账号登录，将默认架构设为 `dbo`，数据库兼容级别至少为 130。账号需能读写数据并创建表、索引和触发器。连接默认加密并验证服务器证书。生产环境请使用证书对应的主机名，并让运行服务的 Java 环境信任签发证书的 CA。仅在隔离测试环境中勾选“跳过服务器证书验证”。

Linux/macOS 首次启动时，留空的 `APP_UID` 和 `APP_GID` 自动使用当前用户的身份，以便应用写入资源和日志目录；以 root 启动时使用容器默认身份。已填写的值会保留。旧配置若仍填写 `10001` 且目录不可写，需要将其改为目录所有者对应的身份；已有部署请保持原身份，避免无法访问原数据。Windows 使用容器默认身份。

`.env` 中声明的变量（包括自定义引用变量）不会被启动终端的同名变量覆盖；隔离仅作用于 Docker 子进程，不修改终端环境。`DOCKER_*`、`HOME`、`USERPROFILE`、`HOMEDRIVE` 和 `HOMEPATH` 控制 Docker 连接或配置目录，不能写入 `.env`，需要时在启动环境中设置。Windows 启动时会将 `.env` 及新建备份的访问权限限制为当前用户、SYSTEM 和 Administrators；`--check` 不修改权限。

已有部署可继续沿用原来的只读 `config/application.yml` 单文件挂载、`.env` 中的 `DB_*` 和资源挂载。应保留原 `.env` 及 `run/` 身份记录。

如果本机没有包内指定的镜像，启动脚本会从包根目录的 `image.tar` 导入该镜像，不会拉取其他镜像。脚本会在启动前检查部署配置，并等待应用健康检查；默认最多等待 300 秒，可用 `--wait-timeout 600` 延长。

```bash
./deploy_linux.sh --check
./deploy_linux.sh --status
./deploy_linux.sh --logs
./deploy_linux.sh --stop
./deploy_linux.sh --restart
```

根目录入口支持 `--check`、`--status`、`--stop`、`--restart`、`--logs`、`--help`；不带参数即启动。`--check` 只读，不提示、不创建文件、不导入镜像。健康检查失败时容器会保留，便于查看日志。停止最多等待 60 秒，之后 Docker 会按容器停止策略结束进程。

## 数据保存

新装通过可写目录挂载将宿主机 `./config/` 映射到容器的 `/config/`，容器账号需要能在该目录写文件。引导成功后，数据库配置保存在宿主机的 `config/application.yml`，容器重建后继续读取。数据库密码可填写明文，也可填写 `${DB_PASSWORD}` 一类的占位符。使用占位符时，先把对应变量写入包根目录的 `.env`，Compose 会将该文件的变量传入容器。

上传资源、外部插件（`resource/app-plugins/`）、AI 工作文件和模型密钥保存在 `resource/`，应用日志保存在 `logs/`。保留原发布目录、`.datavisool-deployment` 和 `run/`，并沿用 `.env` 中既有的 `DATAVISOOL_PROJECT_NAME`。

应用使用外部 MySQL、PostgreSQL 或 SQL Server，发布包不会创建或管理数据库。数据库账号需具备应用运行所需的读写和数据库迁移权限。
