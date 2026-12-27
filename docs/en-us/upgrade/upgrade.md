# Web Upgrade Guide

This guide covers DataVisool Web `2026.13.0`. Find the current version under **Settings** ➔ **About**. The application checks for updates when a system administrator enters the workbench. Read the target release notes before upgrading.

## Identify the Deployment Type

| Deployment type | Data and configuration to keep | Upgrade notes |
| --- | --- | --- |
| Standard deployment | MySQL, PostgreSQL, or SQL Server application database, `config/application.yml`, resource and AI storage directories | Update `server.jar` and `component-docs/` from the same build together |
| Docker app | External MySQL, PostgreSQL, or SQL Server, `.env`, `config/`, `resource/`, `logs/`, `run/`, and `.datavisool-deployment` if present | Match the host architecture and preserve the deployment identity, data, and connection settings |

The Docker launcher has no one-click upgrade or backup command. Check compatibility before changing versions or deployment methods. The service selects upgrade scripts from the JDBC URL. Keep the same database engine during the upgrade. Switching engines requires a separate data migration.

## Before Upgrading

1. Record the current version, deployment path, access URL, and port.
2. Back up the application database (MySQL, PostgreSQL, or SQL Server), external configuration, resources, AI storage, and key files. For installed external plugins, include `app-plugins/` under the actual resource directory.
3. Keep the original deployment package for rollback and confirm that the backup can be read. If the database schema has already been migrated, rollback also requires a matching database backup; restoring only the old JAR is not enough.
4. Verify in a test environment that the target version can load the existing projects and resources. Retest any external SQL Server connections. The updated JDBC driver verifies server certificates by default. Check the host name on the certificate and configure Java to trust the issuing CA.

## Update and Verify

Stop the existing instance and deploy the target package using the [Web Deployment Guide](/deploy/web.md). For a standard package, keep `component-docs/` alongside `server.jar`. When extracting the full deployment package, do not omit that directory. Keep valid values from the existing configuration and add required items from the new template.

A startup script reporting that a process has started does not mean the site is ready. Check the following directly:

- Sign in and open the Project List and existing projects.
- Load images, fonts, videos, 3D models, and server components.
- Check installed versions and runtime status in [Plugin Management](/functions/home/plugin_management.md). Verify that the plugins your projects depend on activate successfully.
- Test database and API connections, model settings, and AI features.
- Open Preview and existing release links; check passwords and expiration dates.
- Check logs for migration, resource-path, or component-document loading errors.

## Differences from Older Guides

References in older guides to `2026.2.0`, macOS resource repair, desktop auto-updates, and standalone runtime packaging apply to other delivery methods. Web updates are performed by the server maintainer. An update notice in the browser does not mean the server has upgraded automatically.
