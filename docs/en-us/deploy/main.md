# Software Deployment

The current user guide covers DataVisool Web. The browser uses one Web service for the frontend, `/api/**` endpoints, and `/static/**` resources. The backend Maven module is `datavisool-service`. Start with [Web Deployment](/deploy/web.md).

## Choose a Web Deployment Package

| Deployment method | Host requirements | Database | Contents |
| --- | --- | --- | --- |
| Standard package | Java 17 | Prepare MySQL separately | `server.jar`, `component-docs/`, external configuration, and platform startup scripts |
| Docker app | Docker and Compose | Prepare MySQL 8.0 separately | App runs in a container; resources remain in the deployment directory |
| Docker allinone | Docker and Compose | MySQL inside the container | App and database run in one container; data is stored in the host's `data/` directory |

- [Standard deployment on Windows](/deploy/web/windows.md)
- [Standard deployment on Linux](/deploy/web/linux.md)
- [Docker app / allinone deployment](/deploy/web/docker.md)
- [Web upgrade and verification](/upgrade/upgrade.md)

This section is for users who have a deployment package. For source development, see [Development Environment](/start.md).
