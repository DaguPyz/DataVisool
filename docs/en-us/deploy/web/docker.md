# Web Docker Deployment

## Requirements

| Package | Container contents | Database | Persistent location |
| --- | --- | --- | --- |
| Docker app | Web application | Existing MySQL 8.0, PostgreSQL, or SQL Server | `config/`, `resource/`, and `logs/` at the package root |

The Docker app package includes an image for the matching architecture, application configuration, `component-docs/` (bundled in the image), Compose files, an environment-variable template, and system startup entry points. The deployment host needs its local Docker Engine or Docker Desktop Linux container engine and Docker Compose v2.20+. Select the `amd64` or `arm64` package matching the server; Node.js, Java, and JDK are not required. The current launcher does not support a remote Docker Engine.

## Extract and Start

After extracting the complete release package, run the appropriate entry point from the package root. Linux example:

```bash
./deploy_linux.sh
```

On Windows, double-click `deploy_windows.cmd`. On macOS, run `deploy_macos.command` with Docker Desktop in Linux container mode. The launcher prepares `.env` at the package root and starts the application. It imports the specified image from `image.tar` if needed.

Prepare a MySQL 8.0, PostgreSQL, or SQL Server database reachable from the container and an account with read, write, and migration permissions. After startup, complete [initial setup](/deploy/web.md) in the browser. If the database runs on the host, use `host.docker.internal` as the database host.

By default, the application is published at `0.0.0.0:8080`. Set `APP_BIND_ADDRESS` and `APP_PORT` in `.env` to change it. Uploaded resources, AI work files, and model keys are stored in `resource/`; application file logs are stored in `logs/`. Keep these directories, `.env`, `config/`, and the startup script in the same release directory.

A new deployment mounts the host's writable `./config/` directory at `/config/`. Setup saves the connection in `config/application.yml` on the host. Enter the database password directly or use an environment variable placeholder such as `${DB_PASSWORD}`. Set the variable in `.env` so Compose passes it into the container. Existing deployments can keep their `.env`, read-only configuration file mount, and administrator account.

## Routine Operations

From the release package root, use the same entry point to check and manage the deployment:

```bash
./deploy_linux.sh --check
./deploy_linux.sh --status
./deploy_linux.sh --logs
./deploy_linux.sh --restart
./deploy_linux.sh --stop
```

`--check` is a read-only check; it does not create configuration or import an image. `--status` checks the instance, `--logs` follows container logs, `--restart` restarts it, and `--stop` stops it. On Windows and macOS, use the package entry point for that system with the same arguments. Docker app startup waits up to 300 seconds for the application health check by default. Extend the wait with `--wait-timeout`. If startup fails, the container and persistent data remain so you can inspect the logs.

The current one-click entry points do not provide database backup or version-upgrade commands. Back up data through the service maintenance process before upgrading, and follow the instructions for the matching version in the target release package.
