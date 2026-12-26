<!-- Licensed under the DataVisool License. See the LICENSE file distributed with this software. -->
# 构建与部署

## 统一构建

从仓库根目录运行：

```bash
node script/build/build-all.mjs
```

统一入口使用 `package.json` 中的版本号，依次生成常规部署 ZIP 和 Docker app 的 amd64/arm64 包，文件输出到 `script/build/release/`。任一产物已存在时会停止，避免覆盖；某一步失败时停止后续步骤并保留已生成的产物。发布包完整生成后才出现在最终路径，这要求输出目录所在文件系统支持硬链接。构建流程只写本地文件，不会上传或部署到服务器。

构建机需要 Node.js 20+、JDK 17、Maven、pnpm，以及支持 amd64 和 arm64 的 Docker Buildx。常规构建在本机生成一次 `datavisool-server/datavisool-service/target/server.jar` 和 `datavisool-server/datavisool-service/target/component-docs`；Docker app 复用这组产物，不重复编译前后端。Docker 构建仍需下载 Java 运行基础镜像并安装系统包，因此需要访问相应镜像仓库和软件包仓库。单独运行 Docker 构建脚本时仍需 Node.js 20+、Docker/Buildx 和已生成的 JAR、组件文档，不需要本机 JDK、Maven 或 pnpm。

单独运行 Docker 构建脚本：

```bash
node script/build/docker-app/build-app.mjs
```

Docker 构建脚本默认读取上述 JAR 和组件文档路径；也可用 `--jar PATH`、`--component-docs DIR` 指定同次常规构建的另一组产物。缺少构建产物时脚本会报错，不会退回到容器内编译。常规和 Docker 打包都会检查 JAR 的 Spring Boot 入口和前端资源。Docker 镜像使用移除内置 `application*.yml` 的 JAR 副本；原常规 JAR 不修改。统一入口还支持 `--target-jdk`、`--maven-home`、`--mvn-command`、`--no-cache` 和 `--dry-run`。

常规构建说明见 [常规部署文档](native/README.md)。Docker app 的运行说明见 [Web Docker 部署](../../docs/zh-cn/deploy/web/docker.md)。

## 发布包部署

Docker app 压缩包只保留包根目录的一键启动方式，包含匹配架构的镜像、配置、部署说明、四个平台入口、对应的 `launch` helper、Compose 文件及环境变量模板。部署服务器不需要 Node.js、Java 或 JDK，但需要 Docker Engine 或 Docker Desktop 的 Linux 容器引擎和 Docker Compose v2.20+。Windows 和 macOS 使用 Docker Desktop 的 Linux 容器模式。服务器架构必须与发布包标注的 `amd64` 或 `arm64` 一致。

解压后运行包根目录入口：Linux 执行 `./deploy_linux.sh`，macOS 执行 `./deploy_macos.command`，Windows 双击 `deploy_windows.cmd`。无参数启动服务，也可使用 `--check`、`--status`、`--logs`、`--stop`、`--restart` 查看和控制服务。入口使用发布包内指定的镜像；本机未加载时会导入包内 `image.tar`，不会拉取其他版本。

Docker app 只运行应用容器，连接外部 MySQL 8.0、PostgreSQL 或 SQL Server。新装时，启动后在浏览器中测试连接并完成初始化。容器通过可写目录挂载，将连接配置保存到宿主机 `config/application.yml`。使用 `${DB_PASSWORD}` 等密码占位符时，先在包根目录的 `.env` 中提供变量值。旧部署继续沿用原配置挂载和 `.env` 中的 `DB_*`。

上传资源、外部插件、AI 文件和模型密钥保存在发布目录的 `resource/`，应用日志保存在 `logs/`。保留原发布目录及 `run/`、`.datavisool-deployment` 和 `.env` 中的部署标识。

当前 Docker 一键入口不提供升级或备份命令。详细参数、数据位置及停止行为见各发布包内的 `部署说明.md`。

## 发布包验收

macOS 和 Linux 可用实际发布包运行以下验收。需要本机 Docker Linux 容器引擎、缓存的 `mysql:8.0` 镜像，以及已安装 Playwright 和浏览器的工作区。每轮创建独立 MySQL 测试容器和临时发布目录，完成后清理。

- Docker app 用例验证只读检查、镜像缺失时从包内导入、数据库密码错误时的启动失败、修正后启动，以及换端口重建和外部 MySQL 重启后的数据读回。需要 Docker Compose v2.20+ 和与引擎架构匹配的解压目录。
- 常规 ZIP 用例用 JDK 17 启动 Java 应用，验证配置检查、端口占用、自动分配端口、重复启动、重启和停止。Docker 只用于提供独立的 MySQL。

```sh
DATAVISOOL_DOCKER_APP_PACKAGE=/path/to/unpacked-docker-app \
  node --test script/build/tests/docker-app-lifecycle.test.mjs

DATAVISOOL_NATIVE_TEST_PACKAGE=/path/to/datavisool-web-release.zip \
  DATAVISOOL_NATIVE_TEST_JAVA_HOME=/path/to/jdk-17 \
  node --test script/build/tests/native-package-lifecycle.test.mjs
```

两条用例都实际登录、保存项目、上传图片并发布，再从原链接读回数据。支持协议 G 的发布包可设 `DATAVISOOL_E2E_DEPLOYMENT_PLUGIN=1`，同时核对安装记录和插件资源。设置 `DATAVISOOL_E2E_ENGINE=webkit` 或 `firefox` 可切换浏览器。

### 外置 MySQL 冷备与升级

此用例使用仓库中的 Docker app 部署 CLI，通过本机的 `mysql` 和 `mysqldump` 实际导出和导入 SQL。源镜像须早于 `2026.12.5.1` 插件安装记录迁移，目标镜像须包含该迁移并支持应用插件协议 G。先将两个与本机 Docker 引擎架构匹配的镜像加载到本地。

```sh
DATAVISOOL_DOCKER_APP_PREVIOUS_IMAGE=datavisool-web:previous-arm64 \
  DATAVISOOL_DOCKER_APP_TARGET_IMAGE=datavisool-web:target-arm64 \
  node --test script/build/tests/docker-app-backup-lifecycle.test.mjs
```

用例检查运行中的应用拒绝备份，数据库导出失败时不生成 `COMPLETE`。随后制造真实的插件表迁移冲突，从完整冷备恢复到独立空库，用原镜像打开项目和发布链接，再重试升级。升级后继续安装测试插件并验证发布页加载插件资源。源数据库与恢复数据库各自使用独立容器。
