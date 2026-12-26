# Web Deployment

This section explains how to deploy a DataVisool Web release package. `datavisool-service` serves the frontend, `/api/**` endpoints, and `/static/**` business resources.

There are two deployment methods:

| Method | What runs | Database | Runtime environment |
| --- | --- | --- | --- |
| Standard deployment | `server.jar` | External MySQL, PostgreSQL, or SQL Server | Java 17 |
| Docker app | Application container | External MySQL 8.0, PostgreSQL, or SQL Server | Docker Engine and Docker Compose v2.20+ |

## Standard Package

The standard ZIP contains `server.jar`, `component-docs/` beside it, `config/application.yml`, deployment notes, and platform startup entry points. Extract the complete release package and keep `component-docs/` alongside `server.jar`. The package includes startup scripts for Linux, Windows, and macOS. Windows also provides command-line helper scripts. See the operating-system deployment pages for manual startup commands.

Use the startup entry point included in the package. It checks for Java 17 and records the process and logs.

- Linux: see [Linux Web Deployment](/deploy/web/linux.md).
- Windows: see [Windows Web Deployment](/deploy/web/windows.md).

## Initial setup

Both packages use an application database to store projects, users, and settings. Prepare an empty database or use an existing DataVisool database. The application needs network access and an account with read, write, and migration permissions.

For SQL Server 2019 or 2022, create the database beforehand. Use SQL Server authentication, the `dbo` default schema and compatibility level 130 or higher. The account needs read and write access and permission to create tables, indexes and triggers. Connections use encryption and certificate verification by default. Use the host name on the certificate and configure Java to trust the issuing CA. Skip certificate verification only in isolated test environments.

1. After startup, open the URL printed by the launcher and select a language in the browser.
2. Choose MySQL (default port `3306`), PostgreSQL (default port `5432`), or SQL Server (default port `1433`). Enter the host, port, database, username, and password, then select **Test connection**.
3. For an empty database, set an initial `admin` password of at least 8 characters and at most 72 UTF-8 bytes. Existing databases keep their administrator accounts.
4. Review the connection and select **Start initialization**. Sign in with the administrator account when setup succeeds.

Setup saves the driver, connection URL, username, and password configuration to `config/application.yml`. Enter the password directly or use a placeholder such as `${DB_PASSWORD}`. For a placeholder, define the variable in the Java process environment or the Docker package's `.env` before startup. Existing deployments with valid settings keep their configuration and database.

## Standard package runtime settings

Before database initialization, the application checks whether it can bind to the configured listening address and port. If it cannot, it reports that the port may be in use or the address may be unavailable. `server.port=0` uses a system-assigned port and skips the fixed-port check. `--check` does not start the application or check the port.

You can omit `datavisool.resource-path.root`; when it is unset, the resource root is based on the Java process working directory. To store uploaded resources elsewhere, configure it explicitly in `config/application.yml` and ensure the service account can read and write there. Configure AI storage and authorization directories as needed.

If you manage the Java process yourself, use the manual command on the operating-system deployment page. Start with the package's `config/application.yml` and keep `component-docs/` alongside the JAR.

## Docker Packages

The Docker app package includes an application image and one-click startup scripts. Choose the `amd64` or `arm64` package that matches the host, and run it with Docker Engine or Docker Desktop's Linux container engine and Docker Compose v2.20+.

See [Web Docker Deployment](/deploy/web/docker.md) for detailed steps, `.env` configuration, persistent directories, and routine operations.
