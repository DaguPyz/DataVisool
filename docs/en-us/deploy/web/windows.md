# Windows Web Deployment

This page covers Windows deployment of the standard Web release ZIP. Extract the complete release ZIP; do not copy only `server.jar`. The included startup script also reads the configuration and `component-docs/` beside the JAR.

## Prepare the Directory and Database

For example, extract the package to `C:\datavisool-web\`. Keep these files and directories together:

- `server.jar`
- `component-docs\`
- `config\application.yml`
- `deploy_windows.cmd` and the other package files

Install Java 17 and prepare a reachable MySQL, PostgreSQL, or SQL Server database and an account with read, write, and migration permissions.

Set the administrator password in the setup page for an empty database. Existing deployments keep the original connection settings and administrator account.

You can omit the resource root; by default, it is based on the Java process working directory. To use a dedicated data directory, configure `datavisool.resource-path.root` in `config\application.yml` and ensure the service account can write to it.

## Start and Manage the Service

Double-click `deploy_windows.cmd` in File Explorer, or run it from PowerShell in the release package root:

```powershell
Set-Location C:\datavisool-web
.\deploy_windows.cmd
```

The application starts in the background. Complete [initial setup](/deploy/web.md) in the browser on first use. Standard output and errors go to `logs\startup.stdout.log` and `logs\startup.stderr.log` respectively. Use these commands to manage the process.

```powershell
.\deploy_windows.cmd --check
.\deploy_windows.cmd --status
.\deploy_windows.cmd --restart
.\deploy_windows.cmd --stop
```

`--check` checks Java and configuration without changing files. The new setup template allows blank database fields. The check does not start the application or test port availability or database connectivity. Use `--status`, `--stop`, and `--restart` to manage the process recorded for this release directory. The launcher does not install Java, register a system service, or configure startup at boot.

## Run Manually (Optional)

To manage the process yourself, run `java -jar` directly. This example assumes the release is in `C:\datavisool-web\`.

```powershell
Set-Location C:\datavisool-web
java -jar "C:\datavisool-web\server.jar" `
  --spring.config.location=file:C:/datavisool-web/config/application.yml
```

Manual startup does not use the package script's process-state or log management. With either method, keep `component-docs\` beside `server.jar`. When updating the JAR, also update `component-docs/` from the same release package.

## Verify the Deployment

Open `http://<server-IP>:8080/` and verify sign-in after setup. Change the default port `8080` with `server.port`. Check `GET /api/setup/status` on the same site. The status is `setup_required` before setup, `initializing` during initialization, or `ready` when the application is ready. For `startup_failed`, check the startup logs. Application resources are served under `/static/**`.
