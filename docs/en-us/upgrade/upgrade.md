# Web Upgrade Guide

This page covers DataVisool Web deployments. The project version checked for this guide is `2026.10.0`; check **Settings → About** and the deployment package notes for the server's actual version and available updates.

## Identify the Deployment Type

| Deployment type | Data and configuration to keep | Upgrade notes |
| --- | --- | --- |
| Standard deployment | MySQL database, `config/application.yml`, actual resource and AI storage directories | Update `server.jar` together with the `component-docs/` from the same build |
| Docker app | External MySQL, `.env` at the package root, `config/`, `resource/`, and `logs/` | Use an app package for the host architecture and keep the data directories and database connection |
| Docker allinone | `.env`, `config/`, and the entire `data/` directory | The database is also under `data/`; do not replace only a resource subdirectory or change the MySQL base version arbitrarily |

The current Docker entry points do not provide a one-click upgrade or backup command. Before migrating across versions or deployment types, confirm data compatibility in the target package notes. A directory move that applies only to the same app and MySQL version is not automatically a cross-version upgrade procedure.

## Before Upgrading

1. Record the current version, deployment path, access URL, and port.
2. Back up the MySQL database, external configuration, and the resource, AI storage, and key-file directories actually in use. Resource paths may be customized, so backing up only the directory containing the JAR is not sufficient.
3. Keep the original deployment package for rollback and confirm that the backup can be read. If the database schema has already been migrated, rollback also requires a matching database backup; restoring only the old JAR is not enough.
4. Verify in a test environment that the target version can load the existing projects and resources.

## Update and Verify

Stop the existing instance and deploy the target package using the [Web Deployment Guide](/deploy/web.md). For a standard package, keep `component-docs/` alongside `server.jar`. When extracting the full deployment package, do not omit that directory. Keep valid values from the existing configuration and add required items from the new template.

A startup script reporting that a process has started does not mean the site is ready. Check the following directly:

- Sign in and open the Project List and existing projects.
- Load images, fonts, videos, 3D models, and server components.
- Use database/API connections, model settings, and AI features.
- Open Preview and existing release links; check passwords and expiration dates.
- Check logs for migration, resource-path, or component-document loading errors.

## Differences from Older Guides

References in older guides to `2026.2.0`, macOS resource repair, desktop auto-updates, and standalone runtime packaging apply to other delivery methods. Web updates are performed by the server maintainer. An update notice in the browser does not mean the server has upgraded automatically.
