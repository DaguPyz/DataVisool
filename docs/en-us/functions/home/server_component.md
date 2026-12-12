# Server Components

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Web Server Components management page](../../assets/web-2026-10/home-components.webp)

Server Components adds custom components to the Main Designer's component list. Open **Server Components** from the left sidebar.

## Supported Files

- `.js`
- `.mjs`
- `.zip`

Upload or replace one component file at a time.

Upload components built with the legacy `datavisool-cli build` command here. See [Server Component Development](/develop/develop_pro.md). For a ZIP built with `datavisool-cli plugin build`, ask a system administrator to upload it in [Plugin Management](/functions/home/plugin_management.md).

## Manage Components

- Select **Upload** and choose or drag in a component file.
- Find components with search and pagination.
- Rename a component, replace its file, or delete one or more records.
- Replace to update an existing component; upload to create a new component record.

After upload, the component is available in the Main Designer. Before deleting it, confirm that no project references it; otherwise, pages that depend on the component may not render correctly.
