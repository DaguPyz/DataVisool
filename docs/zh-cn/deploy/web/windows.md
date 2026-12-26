# Windows Web 部署

本文说明常规 Web 发布 ZIP 的 Windows 部署。请从发布 ZIP 解压完整文件，不要只复制 `server.jar`：包内启动脚本还会读取配置和同级的 `component-docs/`。

## 准备目录和数据库

例如将发布包解压到 `C:\datavisool-web\`。目录中应保留：

- `server.jar`
- `component-docs\`
- `config\application.yml`
- `deploy_windows.cmd` 及包内其他文件

部署机需安装 Java 17，并准备可访问的 MySQL、PostgreSQL 或 SQL Server 数据库和有读写及迁移权限的账号。

使用空库时，在引导页设置管理员密码。已有部署沿用原连接配置和管理员账号。

资源根目录可不配置，默认以 Java 进程工作目录为基准。若改用专门的数据目录，在 `config\application.yml` 中配置 `datavisool.resource-path.root`，并确保运行账号有写权限。

## 启动和管理

在文件资源管理器中双击 `deploy_windows.cmd`，或在 PowerShell 的发布包根目录运行：

```powershell
Set-Location C:\datavisool-web
.\deploy_windows.cmd
```

应用在后台启动。首次部署时，在浏览器中完成[首次设置](/deploy/web.md)。标准输出和错误日志分别写入 `logs\startup.stdout.log` 与 `logs\startup.stderr.log`。常用管理命令如下。

```powershell
.\deploy_windows.cmd --check
.\deploy_windows.cmd --status
.\deploy_windows.cmd --restart
.\deploy_windows.cmd --stop
```

`--check` 只读检查 Java 和配置。新包引导模板允许数据库字段留空。该命令不启动应用，也不检查端口占用或数据库连通性。使用 `--status`、`--stop` 和 `--restart` 管理当前发布目录记录的进程。脚本不安装 Java 或系统服务，也不配置开机自启。

## 手动运行（可选）

自行管理 Java 进程时，可直接运行 `java -jar`。以下示例假设发布包位于 `C:\datavisool-web\`。

```powershell
Set-Location C:\datavisool-web
java -jar "C:\datavisool-web\server.jar" `
  --spring.config.location=file:C:/datavisool-web/config/application.yml
```

手动启动不会使用包内脚本的进程状态和日志管理。无论采用哪种方式，都要保留 `component-docs\` 与 `server.jar` 同级；更新 JAR 时也要同步本次发布包中的 `component-docs\`。

## 验证

打开 `http://服务器IP:8080/`，首次设置完成后确认可以登录。默认端口 `8080` 可通过 `server.port` 修改。访问同一站点的 `GET /api/setup/status` 查看状态，`setup_required` 表示等待设置，`initializing` 表示初始化中，`ready` 表示已就绪，`startup_failed` 时请检查启动日志。业务资源通过 `/static/**` 提供。
