# Web 端部署

本组文档说明拿到 DataVisool Web 发布包后的部署。`datavisool-service` 同时提供前端页面、`/api/**` 接口和 `/static/**` 业务资源。

当前发布包有两种部署方式：

| 方式 | 运行内容 | 数据库 | 运行环境 |
| --- | --- | --- | --- |
| 常规部署 | `server.jar` | 外部 MySQL | Java 17 |
| Docker app | 应用容器 | 外部 MySQL 8.0 | Docker Engine、Docker Compose v2.20+ |

## 常规部署包

常规 ZIP 中包含 `server.jar`、同级 `component-docs/`、`config/application.yml`、部署说明和平台启动入口。请解压完整发布包，并保留 `server.jar` 与 `component-docs/` 的同级关系。包内入口包括 Linux、Windows 和 macOS 启动脚本，其中 Windows 还提供命令行辅助脚本。手动启动命令见操作系统部署页。

推荐使用包内启动入口。它会检查 Java 17，并记录进程和日志。

- Linux：见 [Linux Web 部署](/deploy/web/linux.md)。
- Windows：见 [Windows Web 部署](/deploy/web/windows.md)。

启动后打开脚本输出的地址，按页面顺序选择语言、设置并测试数据库连接、设置管理员账号和确认初始化。请先准备可从 DataVisool 访问的 MySQL 库和具备迁移权限的账号。

空库通过引导设置 `admin` 的初始密码。已有部署沿用原 `config/application.yml` 和数据库账号。引导成功后，数据库连接保存在该文件中。数据库密码可填写明文或 `${DB_PASSWORD}` 一类的占位符，后者从 Java 进程的环境中取值。

应用在数据库初始化前检查配置生效后的监听端口和地址，无法绑定时提示端口可能被占用或地址不可用。`server.port=0` 使用系统分配的端口，跳过固定端口检查；`--check` 不启动应用，也不检查端口。

`datavisool.resource-path.root` 可以不配置；未配置时资源根目录以 Java 进程工作目录为基准。若要把上传资源存到其他位置，可在 `config/application.yml` 中显式配置，并确保运行账号有读写权限。AI 存储和授权目录也按需配置。

若自行管理 Java 进程，可参考操作系统部署页手动运行 `java -jar`。启动时使用发布包的 `config/application.yml`，并保留同级的 `component-docs/`。

## Docker 发布包

Docker app 发布包包含应用镜像和一键启动脚本，部署机不需要 Node.js、Java 或 JDK。系统架构需与发布包标注的 `amd64` 或 `arm64` 匹配；部署机需要本机 Docker Engine 或 Docker Desktop 的 Linux 容器引擎，以及 Docker Compose v2.20+。

详细步骤、`.env` 配置、持久化目录和日常操作见 [Web Docker 部署](/deploy/web/docker.md)。
