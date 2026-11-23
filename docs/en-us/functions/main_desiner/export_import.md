# Import and Export Projects

Import and export are available from **More Project Actions** at the top of the Main Designer. Export creates a ZIP project package and downloads it in the browser. Import writes project data from a ZIP into the current project, then reloads the editor.

## Export a Project

1. Open **More Project Actions** and select **Export Project**.
2. Choose whether to encrypt the entire project package. If encryption is enabled, enter and confirm an export password.
3. Review the export risk notice and confirm. Wait for the server to create the package.
4. The browser downloads a `.zip` file named after the current project.

Export follows project references to collect the entry project and its dependencies. If the dependency graph contains a cycle, export reports an error and stops. A package containing shared API or database data must use full-package encryption; those configurations may also trigger a credential risk notice. You will need the same export password to import an encrypted package, so keep it safe.

## Import a Project

1. Open **More Project Actions**, select **Import Project**, and choose a `.zip` file.
2. If the archive or an encrypted data source inside it requires a password, enter it in the import dialog. Leave the field blank for an unencrypted archive.
3. Select **Start Import** and wait for processing to finish. The page reloads after a successful import.

## Check the Project After Import

Open the project and check its canvas, component references, and data connections. Availability of external services such as shared APIs and databases depends on their configuration in the target environment. Also review external images, videos, fonts, and model resources in the preview.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Project actions menu in the Web app](../../assets/web-2026-10/designer-project-menu.webp)
