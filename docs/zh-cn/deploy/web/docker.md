# Web Docker 部署

## 部署要求

| 发布包 | 容器内容 | 数据库 | 持久化位置 |
| --- | --- | --- | --- |
| Docker app | Web 应用 | 已有 MySQL 8.0、PostgreSQL 或 SQL Server | 包根目录 `config/`、`resource/`、`logs/` |

Docker app 发布包包含匹配架构的镜像、应用配置、`component-docs/`（已打入镜像）、Compose 文件、环境变量模板和系统启动入口。部署机需使用本机 Docker Engine 或 Docker Desktop 的 Linux 容器引擎、Docker Compose v2.20+，并选择与服务器相符的 `amd64` 或 `arm64` 包；不需要 Node.js、Java 或 JDK。当前启动器不支持远程 Docker 引擎。

## 解压并启动

解压完整发布包后，在包根目录运行对应入口。Linux 示例：

```bash
./deploy_linux.sh
```

Windows 双击 `deploy_windows.cmd`。macOS 使用 `deploy_macos.command` 和 Docker Desktop 的 Linux 容器模式。启动器会准备包根目录的 `.env`，再启动应用。包内指定的镜像尚未加载时，启动器从 `image.tar` 导入。

准备容器可访问的 MySQL 8.0、PostgreSQL 或 SQL Server 数据库和有读写及迁移权限的账号。启动后在浏览器完成[首次设置](/deploy/web.md)。数据库在宿主机时，可在引导页填写 `host.docker.internal` 作为主机。

应用默认发布在 `0.0.0.0:8080`，可在 `.env` 中用 `APP_BIND_ADDRESS`、`APP_PORT` 调整。上传资源、AI 工作文件和模型密钥保存在 `resource/`；应用文件日志保存在 `logs/`。请保持这两个目录、`.env`、`config/` 和启动脚本在同一发布目录。

新装将宿主机的 `./config/` 可写挂载到容器的 `/config/`。引导成功后把连接保存到宿主机的 `config/application.yml`。数据库密码可用明文或 `${DB_PASSWORD}` 一类的占位符。使用占位符时先在 `.env` 中设置对应变量，Compose 会将其传入容器。已有部署继续使用原 `.env`、原只读配置文件挂载和已有管理员账号。

## 日常操作

在发布包根目录通过同一入口检查和管理对应部署：

```bash
./deploy_linux.sh --check
./deploy_linux.sh --status
./deploy_linux.sh --logs
./deploy_linux.sh --restart
./deploy_linux.sh --stop
```

`--check` 是只读检查，不创建配置或导入镜像；`--status` 查看实例，`--logs` 跟随容器日志，`--restart` 重启，`--stop` 停止。Windows 和 macOS 使用各自的包内入口并传入相同参数。Docker app 启动时默认最多等待应用健康检查 300 秒，可用 `--wait-timeout` 延长。启动失败时容器和持久化数据会保留，便于检查日志。

当前一键入口不提供数据库备份或版本升级命令。升级前应按服务维护流程备份数据，并以目标发布包内对应版本的说明为准。
