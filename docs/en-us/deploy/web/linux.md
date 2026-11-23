# Linux Web Deployment

This page covers Linux deployment of the standard Web release ZIP. Extract the complete release ZIP; do not copy only `server.jar`. The included startup script also reads the configuration and `component-docs/` beside the JAR.

## Prepare the Directory and Database

For example, extract the package to `/opt/datavisool-web/`. Keep these files and directories together:

- `server.jar`
- `component-docs/`
- `config/application.yml`
- `deploy_linux.sh` and the other package files

Install Java 17 on the deployment host and prepare a working MySQL instance. By default, the startup entry point uses `127.0.0.1:3306`. On first run, it interactively asks for the database name, username, and password. The account needs the permissions required to run the application and migrate the database.

On the first startup with an empty database, the launcher asks you to set an administrator password (at least 8 characters and no more than 72 UTF-8 bytes). Input is not echoed and the password is not saved to the configuration file. For a non-interactive startup, set `DATAVISOOL_ADMIN_PASSWORD`. An existing database's administrator password is not reset.

You can omit the resource root; by default, it is based on the Java process working directory. To use a dedicated data directory, configure `datavisool.resource-path.root` in `config/application.yml` and ensure the service account can write to it.

## Start and Manage the Service

Run this command from the release package root:

```bash
./deploy_linux.sh
```

Enter the database connection details when prompted on first startup. The script runs Java in the background and writes startup output to `logs/startup.log`. For subsequent operations, run:

```bash
./deploy_linux.sh --check
./deploy_linux.sh --status
./deploy_linux.sh --logs
./deploy_linux.sh --restart
./deploy_linux.sh --stop
```

`--check` performs a read-only check; it does not prompt for or modify configuration. It reports an error if database values are missing. `--status`, `--stop`, and `--restart` manage the process recorded for the current release directory. The startup script does not install Java, register a systemd service, or configure startup at boot. For a persistent service, you can connect the package entry point to your own systemd configuration.

## Run Manually (Optional)

If you manage the process yourself, fill in `config/application.yml` before startup, then use Java to run the application. This example assumes the package is at `/opt/datavisool-web/`:

```bash
cd /opt/datavisool-web
java -jar /opt/datavisool-web/server.jar \
  --spring.config.location=file:/opt/datavisool-web/config/application.yml
```

Manual startup does not use the package script's process-state or log management. With either method, keep `component-docs/` beside `server.jar`. When updating the JAR, also update `component-docs/` from the same release package.

## Verify the Deployment

Open `http://<server-IP>:8080/` and check the page. An example application API is `/api/show/list`; business resources are served through `/static/**`. The default port is `8080`; change it with `server.port` in the configuration file.
