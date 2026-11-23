# User Management

User Management maintains standard system accounts and their roles. The sidebar entry, user list, create action, and bulk-delete interface are available only to system administrators (`SYSTEM_ADMIN`). Other signed-in users cannot manage accounts from this page.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Web User Management page](../../assets/web-2026-10/home-users.webp)

## Available Actions

- Search and paginate through users. The search prompt says it can find a username, name, or email, but the current search matches names only.
- Create a user or edit the user's name, username, phone number, email, and role.
- Select one or more records and delete those users.

The user list does not include system administrator accounts. The create form has no password field; new accounts use the system's initial password. An administrator should communicate it through a secure channel. After the first sign-in, users should change it under [Account Settings](/functions/home/setting.md).

## Create or Edit a User

1. Select **New User**, or select **Edit** on the user's row.
2. Enter a username and name. Phone and email are optional.
3. Under **Role Authorization**, select one or more available roles.
4. Select **Submit** to save.

Deletion requires confirmation and cannot be undone from this page. Confirm that the account and its access permissions are no longer needed before deleting it.
