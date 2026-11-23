# Web Docker Deployment

This page covers the one-click Docker app and Docker allinone packages for the current Web service.

## Choose a Package

| Package | Container contents | Database | Persistent location |
| --- | --- | --- | --- |
| Docker app | Web application | Connects to an existing MySQL 8.0 | `resource/` and `logs/` at the package root |
| Docker allinone | Web application and MySQL in one container | MySQL included in the package | `data/` at the package root |

Both packages include an image for the matching architecture, application configuration, `component-docs/` (bundled in the image), Compose files, an environment-variable template, and system startup entry points. The deployment host needs its local Docker Engine or Docker Desktop Linux container engine and Docker Compose v2.20+. Select the `amd64` or `arm64` package matching the server; Node.js, Java, and JDK are not required. The current launcher does not support a remote Docker Engine.

## Extract and Start

After extracting the complete release package, run the appropriate entry point from the package root. Linux example:

```bash
./deploy_linux.sh
```

On Windows, double-click `deploy_windows.cmd` or run `.\deploy_windows.cmd` from PowerShell. On macOS, use `deploy_macos.command` with Docker Desktop's Linux container mode. On first run, the launcher creates `.env` at the package root and prompts for any missing database configuration. With no arguments, it starts the service. If the specified image has not been loaded, the launcher imports it from `image.tar` in the package root; it does not pull another image.

### Docker app

This package runs only the application container. Provide MySQL 8.0 separately and prepare the database and application account first. On first startup, enter the database name, username, and password when prompted; the values are saved to `.env` at the package root. The default connection address is `host.docker.internal:3306`. If MySQL is elsewhere, set `DB_HOST` and `DB_PORT` in `.env` to an address and port reachable from the container, then start the service. The database account needs the permissions required by the application and migrations.

By default, the application is published at `0.0.0.0:8080`. Set `APP_BIND_ADDRESS` and `APP_PORT` in `.env` to change it. Uploaded resources, AI work files, and model keys are stored in `resource/`; application file logs are stored in `logs/`. Keep these directories, `.env`, `config/`, and the startup script in the same release directory.

### Docker allinone

This package runs the application and MySQL in one container. On first startup, enter the database name, username, and password in `.env`. The first password entered is also used to initialize the application database account and the MySQL root account. Editing `.env` after initialization does not change existing passwords.

For both Docker packages, the first start with an empty database also requires an initial `admin` password in `datavisool:` under `config/application.yml` at the package root. It must be at least 8 characters and no more than 72 UTF-8 bytes. After initialization, remove this setting and any backup that may contain the password. An existing database's administrator password is not reset.

Database files, credentials, uploaded resources, and application logs are stored in `data/` at the package root. Recreated containers continue using this directory, so keep it as persistent data. By default, the application is published at `0.0.0.0:8080`, and MySQL is mapped only to host address `127.0.0.1:3306`. Change the host mappings with `APP_BIND_ADDRESS`, `APP_PORT`, `MYSQL_BIND_ADDRESS`, and `MYSQL_PORT` in `.env`. After changing them, run `./deploy_linux.sh --restart` (use the corresponding entry point for your system).

Before moving allinone data, stop the container normally using the original package entry point, then copy the entire `data/`, `config/`, and `.env`. Do not copy a running database directory. The application version, architecture, and MySQL base version must be compatible with the target package. For credential and migration constraints, follow `部署说明.md` in the release package for the same version.

## Routine Operations

From the release package root, use the same entry point to check and manage the deployment:

```bash
./deploy_linux.sh --check
./deploy_linux.sh --status
./deploy_linux.sh --logs
./deploy_linux.sh --restart
./deploy_linux.sh --stop
```

`--check` is a read-only check; it does not create configuration or import an image. `--status` checks the instance, `--logs` follows container logs, `--restart` restarts it, and `--stop` stops it. On Windows and macOS, use the package entry point for that system with the same arguments. Docker app startup waits up to 300 seconds for the application health check by default; allinone waits up to 600 seconds. Extend either wait with `--wait-timeout`. If startup fails, the container and persistent data remain so you can inspect the logs.

The current one-click entry points do not provide database backup or version-upgrade commands. Back up data through the service maintenance process before upgrading, and follow the instructions for the matching version in the target release package.
