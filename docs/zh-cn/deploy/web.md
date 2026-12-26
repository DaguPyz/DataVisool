# Web 端部署

本组文档说明拿到 DataVisool Web 发布包后的部署。`datavisool-service` 同时提供前端页面、`/api/**` 接口和 `/static/**` 业务资源。

当前发布包有两种部署方式：

| 方式 | 运行内容 | 数据库 | 运行环境 |
| --- | --- | --- | --- |
| 常规部署 | `server.jar` | 外部 MySQL、PostgreSQL 或 SQL Server | Java 17 |
| Docker app | 应用容器 | 外部 MySQL 8.0、PostgreSQL 或 SQL Server | Docker Engine、Docker Compose v2.20+ |

## 从旧版本升级静态资源

首次升级前，先停止旧实例和写入任务，一起备份数据库与资源目录。保留原来的工作目录或显式指定同一个 `datavisool.resource-path.root`。如果历史项目用绝对地址引用本机素材，在配置文件的 `datavisool.assets.legacy-origins` 填入这些来源，多个来源用英文逗号分隔。先启动一个新实例，待日志显示“静态资源引用迁移完成”再核对原发布链接。出现错误时按日志中的来源类型和编号检查文件及归属，修复后重新启动。

发布链接保持不变。请让后端处理 `/static/` 和 `/api/release/` 请求，移除旧的静态目录直读映射，清除旧缓存。站外匿名访问请使用发布链接。允许用户发布自定义脚本时，将展示端与管理端部署在不同源。旧标签页请刷新后再覆盖发布。

默认仅检查回收候选。确认引用和备份后，可将 `datavisool.assets.cleanup-enabled` 设为 `true`，解除最后一条引用满 168 小时后才允许回收。可用 `datavisool.assets.retention-hours` 调整保留时间。

## 常规部署包

常规 ZIP 中包含 `server.jar`、同级 `component-docs/`、`config/application.yml`、部署说明和平台启动入口。请解压完整发布包，并保留 `server.jar` 与 `component-docs/` 的同级关系。包内入口包括 Linux、Windows 和 macOS 启动脚本，其中 Windows 还提供命令行辅助脚本。手动启动命令见操作系统部署页。

推荐使用包内启动入口。它会检查 Java 17，并记录进程和日志。

- Linux：见 [Linux Web 部署](/deploy/web/linux.md)。
- Windows：见 [Windows Web 部署](/deploy/web/windows.md)。

## 首次设置

常规包和 Docker app 都要连接应用数据库，用于保存项目、用户和设置。提前创建空库，或接入已有的 DataVisool 数据库。请确保应用能访问该库，账号具备读写和迁移权限。

使用 SQL Server 2019 或 2022 时，请预先建库，使用 SQL Server 账号登录，将默认架构设为 `dbo`，数据库兼容级别至少为 130。账号需能读写数据并创建表、索引和触发器。连接默认加密并验证服务器证书。生产环境请使用证书对应的主机名，并让运行服务的 Java 环境信任签发证书的 CA。仅在隔离测试环境中勾选“跳过服务器证书验证”。

1. 启动后打开脚本输出的地址，在浏览器选择语言。
2. 选择 MySQL（默认端口 `3306`）、PostgreSQL（默认端口 `5432`）或 SQL Server（默认端口 `1433`），填写主机、端口、库名、用户名和密码，点击 **测试连接**。
3. 空库需设置 `admin` 的初始密码，至少 8 个字符、最多 72 个 UTF-8 字节。已有库沿用原管理员账号。
4. 核对连接信息，点击 **开始初始化**。成功后用管理员账号登录。

引导成功后，驱动、连接地址、用户名和密码配置保存在 `config/application.yml`。密码可以填写明文或 `${DB_PASSWORD}` 等占位符。使用占位符时，启动前在 Java 进程环境或 Docker 包的 `.env` 中提供对应变量。已有有效配置的部署继续使用原配置和数据库。

## 常规包运行配置

应用在数据库初始化前检查配置生效后的监听端口和地址，无法绑定时提示端口可能被占用或地址不可用。`server.port=0` 使用系统分配的端口，跳过固定端口检查；`--check` 不启动应用，也不检查端口。

`datavisool.resource-path.root` 可以不配置；未配置时资源根目录以 Java 进程工作目录为基准。若要把上传资源存到其他位置，可在 `config/application.yml` 中显式配置，并确保运行账号有读写权限。AI 存储和授权目录也按需配置。

若自行管理 Java 进程，可参考操作系统部署页手动运行 `java -jar`。启动时使用发布包的 `config/application.yml`，并保留同级的 `component-docs/`。

## Docker 发布包

Docker app 发布包包含应用镜像和一键启动脚本，部署机不需要 Node.js、Java 或 JDK。系统架构需与发布包标注的 `amd64` 或 `arm64` 匹配；部署机需要本机 Docker Engine 或 Docker Desktop 的 Linux 容器引擎，以及 Docker Compose v2.20+。

详细步骤、`.env` 配置、持久化目录和日常操作见 [Web Docker 部署](/deploy/web/docker.md)。
