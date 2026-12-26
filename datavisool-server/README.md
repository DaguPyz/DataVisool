<!-- Licensed under the DataVisool License. See the LICENSE file distributed with this software. -->
# DATAVISOOL WEB SERVER

DataVisool 的单服务后端工程。当前交付形态已经收敛为 `datavisool-service` 单服务：前端构建产物、`/api/**` 接口和 `/static/**` 业务资源都由同一个 Spring Boot 服务提供，不再需要独立前端 Nginx。

- Java 17
- Spring Boot 3.2.5
- MyBatis Plus 3.5.5

## 部署说明

推荐直接查看 [部署说明](../datavisool-doc/部署说明.md)。

直接使用 `prod` 配置启动时，需设置 `DB_URL`（完整 JDBC 地址）、`DB_USER` 和 `DB_PASSWORD` 环境变量。驱动默认使用 MySQL。PostgreSQL 请设置 `DB_DRIVER=org.postgresql.Driver`，SQL Server 请设置 `DB_DRIVER=com.microsoft.sqlserver.jdbc.SQLServerDriver`，连接地址示例为 `jdbc:sqlserver://db.example.com:1433;databaseName=datavisool;encrypt=true;trustServerCertificate=false`。常规发布包使用其外部配置文件，配置方式见部署说明。

源码开发使用 `dev` 配置时，需设置 `DB_PASSWORD` 环境变量。全新数据库首次初始化前还需设置 `DATAVISOOL_ADMIN_PASSWORD`，用于创建 `admin` 管理员账号；密码至少 8 个字符且不超过 72 个 UTF-8 字节。已有数据库不会重置管理员密码，初始化成功后可移除该环境变量。

## 跨平台发布脚本

常规部署包正常启动或执行 `--restart` 时，若 `JAVA_HOME` 无效、找不到 Java 或版本不是 17，会交互询问 JDK 安装根目录；输入路径只用于本次运行，不保存或修改系统环境变量。无终端或执行 `--check` 时只报错，不询问。

`script/build/native/deploy.js` 按当前单服务链路实现了跨平台发布，可在 Windows 和 macOS 上通过 Node.js 执行：

```bash
node script/build/native/deploy.js --dry-run
node script/build/native/deploy.js
```

默认会执行 `mvn -pl datavisool-service -am clean package -DskipTests`，然后在本机生成 ZIP：`script/build/release/datavisool-web-v<版本号>-release.zip`。包内包含 `server.jar`、`component-docs/`、`部署说明.md`、`config/application.yml` 和四个平台入口脚本。

部署机需要 Java 17 和可用的 MySQL、PostgreSQL 或 SQL Server 数据库。解压后运行对应平台入口，从浏览器打开脚本输出的地址。选择语言和数据库类型，填写并测试连接，空库设置 `admin` 初始密码，确认后开始初始化。成功后连接保存到 `config/application.yml`。数据库密码可以用明文或 `${DB_PASSWORD}` 等环境变量占位符。已有部署保留原配置、账号和数据。

`--check` 只读检查 Java 和配置，允许引导模板的数据库字段留空，不检查数据库连通性。应用在后台运行，可用 `--status`、`--stop` 和 `--restart` 管理。配置细节见[部署说明](../datavisool-doc/部署说明.md)。在仓库根目录执行 `node script/build/native/deploy.js --help` 查看构建参数。

## 资源目录

外部 `application.yml` 中可以按需覆盖资源根目录；未配置时默认使用 Java 进程工作目录。示例：

```yaml
datavisool:
  resource-path:
    root: /usr/app/resource
```

服务会在该根目录下继续使用 `/static/images`、`/static/covers`、`/static/avatar`、`/static/components` 等子路径映射运行时资源。
