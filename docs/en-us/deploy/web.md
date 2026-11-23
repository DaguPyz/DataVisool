# Web Deployment

This section explains how to deploy a DataVisool Web release package. `datavisool-service` serves the frontend, `/api/**` endpoints, and `/static/**` business resources.

There are three deployment methods:

| Method | What runs | Database | Runtime environment |
| --- | --- | --- | --- |
| Standard deployment | `server.jar` | External MySQL | Java 17 |
| Docker app | Application container | External MySQL 8.0 | Docker Engine and Docker Compose v2.20+ |
| Docker allinone | App and MySQL in one container | MySQL in the package | Docker Engine and Docker Compose v2.20+ |

## Standard Package

The standard ZIP contains `server.jar`, `component-docs/` beside it, `config/application.yml`, deployment notes, and platform startup entry points. Extract the complete release package and keep `component-docs/` alongside `server.jar`. The package includes startup scripts for Linux, Windows, and macOS. Windows also provides command-line helper scripts. See the operating-system deployment pages for manual startup commands.

We recommend the startup entry point included in the package. It checks for Java 17, interactively fills in missing database connection values, and records the process and logs:

- Linux: see [Linux Web Deployment](/deploy/web/linux.md).
- Windows: see [Windows Web Deployment](/deploy/web/windows.md).

By default, the startup script connects to `127.0.0.1:3306`. On first startup, it asks for the database name, username, and password. Prepare a working MySQL instance and an account with database-creation and migration permissions, then enter the values when prompted. The deployment owner provides the actual database name.

On the first startup with an empty database, the launcher asks you to set the initial password for `admin` (at least 8 characters and no more than 72 UTF-8 bytes). Input is not echoed and the password is not written to the configuration file. For a non-interactive start, set `DATAVISOOL_ADMIN_PASSWORD`. An existing database's administrator password is not reset.

Before database initialization, the application checks whether it can bind to the configured listening address and port. If it cannot, it reports that the port may be in use or the address may be unavailable. `server.port=0` uses a system-assigned port and skips the fixed-port check. `--check` does not start the application or check the port.

You can omit `datavisool.resource-path.root`; when it is unset, the resource root is based on the Java process working directory. To store uploaded resources elsewhere, configure it explicitly in `config/application.yml` and ensure the service account can read and write there. Configure AI storage and authorization directories as needed.

If you manage the Java process yourself, you can run `java -jar` manually; examples are on the operating-system deployment pages. Before manual startup, fill in the database connection values in `config/application.yml`. Keep `component-docs/` alongside the JAR.

## Docker Packages

The current Docker packages are Docker app and Docker allinone. They use the images and one-click startup scripts included in the package; the deployment host does not need Node.js, Java, or JDK. The host architecture must match the package's `amd64` or `arm64` label. The host needs its local Docker Engine or Docker Desktop Linux container engine and Docker Compose v2.20+.

See [Web Docker Deployment](/deploy/web/docker.md) for detailed steps, `.env` configuration, persistent directories, and routine operations.

## Scope

Docker app and allinone here are the current Web service deployment packages.
