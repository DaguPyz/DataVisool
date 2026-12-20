<div align="center">
  <img src="datavisool-app/src/shared/assets/datavisool-logo.webp" alt="DataVisool logo" width="112" />

  <h1>DataVisool Web</h1>

  <p><strong>Bring data, visuals, and interactions together.</strong></p>
  <p>A browser-based designer for dashboards and data visualizations.</p>
  <p>React · TypeScript · Spring Boot · MySQL · PostgreSQL</p>
  <p><a href="README_CN.md">简体中文</a> &nbsp; | &nbsp; English</p>

  <p>
    <a href="#features">Features</a> &nbsp;·&nbsp;
    <a href="#system-requirements">System Requirements</a> &nbsp;·&nbsp;
    <a href="#getting-started">Getting Started</a> &nbsp;·&nbsp;
    <a href="#migrate-from-lcp">Migrate from LCP</a> &nbsp;·&nbsp;
    <a href="#run-from-source">Run from Source</a> &nbsp;·&nbsp;
    <a href="#documentation">Documentation</a> &nbsp;·&nbsp;
    <a href="#license">License</a>
  </p>
</div>

---

DataVisool Web brings canvas editing, data configuration, and visual interaction design into the browser. Combine charts and other components to build, preview, and publish visualizations.

## Product Demo

[![DataVisool Web: building a dashboard](docs/media/videos/datavisool-demo-en.gif)](docs/media/videos/datavisool-demo-en-1080p.mp4)

<p align="center"><sub>Building a dashboard in DataVisool with sample data. <a href="docs/media/videos/datavisool-demo-en-1080p.mp4">Open the full video</a>.</sub></p>

<details>
<summary>Play the full video in supported Markdown viewers</summary>

<video controls preload="none" width="960" poster="docs/media/videos/datavisool-demo-en.png">
  <source src="docs/media/videos/datavisool-demo-en-1080p.mp4" type="video/mp4">
  <a href="docs/media/videos/datavisool-demo-en-1080p.mp4">Open the English demo video</a>
</video>

</details>

## Features

| | |
| --- | --- |
| **Visual canvas**<br>Add charts, text, images, video, maps, and 3D models; adjust their layout and appearance. | **Data connections**<br>Configure static data, APIs, databases, WebSocket, and MQTT sources. |
| **Blueprint interactions**<br>Connect component events and actions to build interactive behavior. | **AI assistance**<br>Configure a model and use AI-driven features in the designer. |
| **Extensions**<br>Add canvas components, workbench pages, and services with plugins, or maintain existing server components. | **Project management**<br>Preview and publish projects, manage access settings, and import or export project packages. |

## System Requirements

For a small deployment with the application and database on one host, start with **2 CPU cores, 4 GB of RAM, and 20 GB of free SSD space**. If you use an existing site, only the client specifications apply.

[![Minimum and recommended server and client specifications for DataVisool Web](docs/media/datavisool-requirements-en.png)](docs/media/datavisool-requirements-en.png)

<details>
<summary>View specifications and deployment dependencies as text</summary>

| Environment | Suggested minimum | Recommended |
| --- | --- | --- |
| Server (application and database together) | 2 cores, 4 GB RAM, 20 GB free SSD space | 4 cores, 8 GB RAM, 50 GB free SSD space |
| Client (browser) | 4 cores, 8 GB RAM, integrated graphics, 1366 × 768 | 6 cores, 16 GB RAM, dedicated GPU, 1920 × 1080 |

- **Server** — We recommend 64-bit Linux. No dedicated GPU is required. Allow extra storage for uploaded images, videos, 3D models, and backups.
- **Deployment** — Use Java 17 or Docker. We recommend Docker Engine with Docker Compose v2.20+. Provide a separate MySQL 8.0 or PostgreSQL instance. See the [Web deployment guide](docs/en-us/deploy/web.md).
- **Client** — Use the latest stable release of Chrome or Edge. Viewing 3D models requires WebGL 2.0 support in the browser and graphics hardware. Client specifications are estimates. Test your dashboard on the target device.

</details>

<details>
<summary>View resource-limited test results for 2026.12.0</summary>

We tested the Linux ARM64 release image locally with MySQL 8.0.46 under separate CPU and memory limits. The table shows the highest memory usage recorded for each container across two runs.

| Container | CPU limit | Memory limit | Peak memory |
| --- | --- | --- | --- |
| DataVisool Web | 1 core | 512 MiB | ~487 MiB |
| MySQL | 1 core | 768 MiB | ~618 MiB |

- In **Chrome**, we signed in, uploaded an image, saved the project, and verified that the image loaded after publication. On a separate 1920 × 1080 dashboard built with ECharts, all 12 charts rendered in both the designer and the published view.
- **Concurrent access** used two text-only projects and six readers. Over 60 seconds, 940 reads and 76 save-and-publish cycles completed successfully. All version and content checks passed.

Container figures exclude host operating system overhead. A 2-core host with 2 GB of RAM may be suitable for a light trial, but we did not test that host configuration. The tests did not cover low-end client devices, large 3D scenes, or sustained high concurrency.

</details>

## Getting Started

### Access DataVisool

Open a deployed DataVisool Web instance in your browser and sign in with an account provided by its administrator. To deploy a service, see the [Web deployment guide](docs/en-us/deploy/web.md).

### Create Your First Project

1. Create a project from the console or project list.
2. Drag components onto the canvas and adjust their layout.
3. Configure static data or connect a data source.
4. Optionally, use the blueprint editor to connect events and actions.
5. Save, preview, and publish your project.

The [quick start](docs/en-us/quick_start/quick_start.md) includes screenshots and detailed steps.

## Migrate from LCP

The current Web importer can attempt supported LCP project ZIPs with a legacy manifest, as well as no-manifest ZIPs containing exactly one valid `.lc` project data file. Real samples of manifest version 1 and no-manifest packages have not been verified; compatibility cannot be determined from the LCP application version alone.

Old application directories, databases, and standalone `.lc` files cannot be imported as project ZIPs; unknown formats, unsupported encryption, and damaged packages also fail. Even supported packages can contain components that cannot be converted, missing assets, or data sources that need reconfiguration. Import success does not guarantee identical visuals or interactions.

Back up the original, import into an empty DataVisool Web project, and check the visuals, assets, data, and interactions. For package identification, unsupported cases, and remedies, see the **[LCP migration guide](docs/migration-lcp-en.md)**.

## Run from Source

Install Node.js, pnpm, JDK 17, Maven, and MySQL for the default `dev` profile. Release packages also offer PostgreSQL during initial setup. Set up a local or isolated database and configure its connection in `datavisool-server/datavisool-service/src/main/resources/application-dev.yml` before starting the server. Set `DB_PASSWORD` in the environment; for a new database also set `DATAVISOOL_ADMIN_PASSWORD` to the initial `admin` password (at least 8 characters and at most 72 UTF-8 bytes). Remove the latter after initialization. Existing databases retain their administrator password. The default development profile enables database checks and migrations.

From the repository root:

```bash
# Install frontend dependencies
pnpm install

# Install the shared backend module and start the service
cd datavisool-server
mvn -pl datavisool-common -am install -DskipTests
mvn -f datavisool-service/pom.xml spring-boot:run
```

In a second terminal at the repository root:

```bash
pnpm -F datavisool-app dev
```

Open the address printed by Vite. The frontend development server proxies `/api/**` and `/static/**` to `http://127.0.0.1:8080` by default; login and project storage require the backend and database. For configuration, builds, and tests, see [source development](docs/en-us/start.md).

## Project Structure

| Directory | Contents |
| --- | --- |
| [`datavisool-app`](datavisool-app/) | React application, dashboard designer, and frontend tests |
| [`datavisool-cli`](datavisool-cli/) | Scaffolding, development, and ZIP builds for application plugins and legacy server components |
| [`datavisool-icons`](datavisool-icons/) | Shared icon library |
| [`datavisool-interaction-engine`](datavisool-interaction-engine/) | Canvas drag, resize, selection, and snapping |
| [`datavisool-sdk`](datavisool-sdk/) | Plugin and component contracts, plugin package validation, types, and utilities |
| [`datavisool-ui`](datavisool-ui/) | Shared React UI components |
| [`datavisool-server`](datavisool-server/) | Spring Boot service, APIs, and resource handling |
| [`docs/en-us`](docs/en-us/) and [`docs/zh-cn`](docs/zh-cn/) | English and Chinese user guide, deployment, and development documentation |
| [`script/build`](script/build/) | Scripts for building Web deployment packages |

## Documentation

- [User Guide](docs/en-us/README.md) — product features and common tasks
- [Quick Start](docs/en-us/quick_start/quick_start.md) — create and publish a dashboard
- [Migrating from LCP](docs/migration-lcp-en.md) — package support, boundaries, and remedies
- [Legacy Package Compatibility](datavisool-doc/旧项目包导入兼容清单.md) — supported conversions and limitations (Chinese)
- [Web Deployment](docs/en-us/deploy/web.md) — Java and Docker deployment options
- [Source Development](docs/en-us/start.md) — local setup and builds
- [Plugin Management](docs/en-us/functions/home/plugin_management.md) — Install, enable, update, and troubleshoot plugins
- [Application Plugin Development](docs/en-us/develop/app_plugins.md) — Create, test locally, package, and validate plugins
- [Component Development](docs/en-us/develop/index.md) — Maintain legacy server components

## Feedback and Contributions

Use the repository hosting platform's issue tracker to report problems or suggest improvements. Before submitting changes, read the project license and run the checks relevant to your changes.

## License

This project uses the [DataVisool License](LICENSE). Personal use, teaching and research, nonprofit activities, and an organization's own internal business use are permitted free of charge. Providing or distributing the software to third parties, client projects, and other specified commercial uses require prior written authorization. Organizations must retain the DataVisool branding during internal use.

**The current license is not an open-source license as defined by the OSI.** Please read the full license and applicable third-party licenses before using, modifying, or sharing the software.
