# Web Deployment

This section explains how to deploy a DataVisool Web release package. `datavisool-service` serves the frontend, `/api/**` endpoints, and `/static/**` business resources.

There are two deployment methods:

| Method | What runs | Database | Runtime environment |
| --- | --- | --- | --- |
| Standard deployment | `server.jar` | External MySQL | Java 17 |
| Docker app | Application container | External MySQL 8.0 | Docker Engine and Docker Compose v2.20+ |

## Standard Package

The standard ZIP contains `server.jar`, `component-docs/` beside it, `config/application.yml`, deployment notes, and platform startup entry points. Extract the complete release package and keep `component-docs/` alongside `server.jar`. The package includes startup scripts for Linux, Windows, and macOS. Windows also provides command-line helper scripts. See the operating-system deployment pages for manual startup commands.

Use the startup entry point included in the package. It checks for Java 17 and records the process and logs.

- Linux: see [Linux Web Deployment](/deploy/web/linux.md).
- Windows: see [Windows Web Deployment](/deploy/web/windows.md).

Open the address printed by the launcher. Choose a language, enter and test the database connection, set up the administrator, and confirm initialization. Prepare a reachable MySQL database and an account with migration permissions.

Set the initial `admin` password in the browser for an empty database. Existing deployments keep their database configuration and accounts. Setup saves the connection in `config/application.yml`. Enter the database password directly or supply an environment variable placeholder such as `${DB_PASSWORD}`. Set the referenced variable in the Java process environment.

Before database initialization, the application checks whether it can bind to the configured listening address and port. If it cannot, it reports that the port may be in use or the address may be unavailable. `server.port=0` uses a system-assigned port and skips the fixed-port check. `--check` does not start the application or check the port.

You can omit `datavisool.resource-path.root`; when it is unset, the resource root is based on the Java process working directory. To store uploaded resources elsewhere, configure it explicitly in `config/application.yml` and ensure the service account can read and write there. Configure AI storage and authorization directories as needed.

If you manage the Java process yourself, use the manual command on the operating-system deployment page. Start with the package's `config/application.yml` and keep `component-docs/` alongside the JAR.

## Docker Packages

The Docker app package includes an application image and one-click startup scripts. Choose the `amd64` or `arm64` package that matches the host, and run it with Docker Engine or Docker Desktop's Linux container engine and Docker Compose v2.20+.

See [Web Docker Deployment](/deploy/web/docker.md) for detailed steps, `.env` configuration, persistent directories, and routine operations.
