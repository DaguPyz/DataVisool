# Start the Web Source Development Environment

This page is for developers working on the DataVisool Web source code. If you only use the product or deploy a release package, see the [Quick Start](/quick_start/quick_start.md) and [Web Deployment](/deploy/web.md), respectively.

## Project and Environment

| Directory | Contents |
| --- | --- |
| `datavisool-app/` | React, TypeScript, and Vite frontend application |
| `datavisool-cli/` | CLI for [application plugins](/develop/app_plugins.md) and legacy server components |
| `datavisool-sdk/` | Shared plugin and component contracts and package validation |
| `datavisool-ui/`, `datavisool-icons/` | Shared UI components and icons |
| `datavisool-interaction-engine/` | Canvas interaction engine |
| `datavisool-server/` | Maven backend project; the application module is `datavisool-service` |
| `script/build/` | Build scripts for standard ZIP and Docker app release packages |

Install Git, Node.js, pnpm, JDK 17, Maven, and prepare MySQL for the default `dev` profile. Release packages also support PostgreSQL during initial setup. Docker is not required to run the frontend development server. Node.js 20+ is required to build all release packages; Docker packages also require Docker Buildx.

## Install Frontend Dependencies

From the repository root, install the pnpm workspace dependencies:

```bash
pnpm install
```

## Start the Backend

From the repository root, go to `datavisool-server/`, install the `datavisool-common` dependency, then run the Spring Boot start target only for `datavisool-service`:

```bash
cd datavisool-server
mvn -pl datavisool-common -am install -DskipTests
mvn -f datavisool-service/pom.xml spring-boot:run
```

Do not combine `spring-boot:run` with `-am` in this multi-module project. `-am` would also select the common module, which has no application entry point.

The default configuration activates the `dev` profile. Its file is `datavisool-server/datavisool-service/src/main/resources/application-dev.yml`. Before development, configure your own local or isolated test database and set the `DB_PASSWORD` environment variable. For a new database, also set `DATAVISOOL_ADMIN_PASSWORD` on the first startup to create the `admin` account. The password must be at least 8 characters and no more than 72 UTF-8 bytes. After initialization, you can remove this variable; an existing database's password will not be reset. Database checking and migration are enabled by default and run when the service starts. The check may attempt database creation only when MySQL reports an unknown database. Do not point a local development connection at a production database containing real data.

## Start the Frontend

Open another terminal at the repository root:

```bash
pnpm -F datavisool-app dev
```

Open the address printed by Vite in the terminal. The dev server proxies `/api/**` and `/static/**` to `http://127.0.0.1:8080`. If the backend runs at another address, set the proxy target when starting the frontend:

```bash
DATAVISOOL_SERVER_DEV_TARGET=http://127.0.0.1:18080 pnpm -F datavisool-app dev
```

Windows PowerShell:

```powershell
$env:DATAVISOOL_SERVER_DEV_TARGET = "http://127.0.0.1:18080"
pnpm -F datavisool-app dev
```

Vite provides the development page and API proxy. Sign-in, project saving, and resource read/write operations also require a running backend and database.

To try initial setup in development, copy `script/build/native/application.yml` to `config/application.yml` in an isolated test directory and point `--spring.config.location` at that file. The browser checks `/api/setup/status` through Vite before opening the setup wizard.

## Build and Check

Build the frontend from the repository root:

```bash
pnpm -F datavisool-app build
```

This command generates AI component specification documents, runs the TypeScript check, and performs a Vite production build. In production, `datavisool-service` serves the Web application, API, and business resources together. Build a standard ZIP with:

```bash
node script/build/native/deploy.js
```

Build a standard ZIP and Docker release packages for both architectures with:

```bash
node script/build/build-all.mjs
```

The combined build requires Node.js 20+, JDK 17, Maven, pnpm, and Docker Buildx with amd64/arm64 support. Release commands build and package locally; they do not upload to a server automatically. See `script/build/README.md` in the repository for build parameters and package contents.
