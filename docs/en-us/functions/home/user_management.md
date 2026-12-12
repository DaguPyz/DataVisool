# User Management

User Management maintains standard system accounts and their roles. The sidebar entry, user list, create action, and bulk-delete interface are available only to system administrators (`SYSTEM_ADMIN`). Other signed-in users cannot manage accounts from this page.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Web User Management page](../../assets/web-2026-10/home-users.webp)

## Available Actions

- Search by username, name, or email and page through the results.
- Create a user or edit the user's name, username, phone number, email, and role.
- Select one or more records and delete those users.

The list excludes system administrators. Share the initial password with each new user through a secure channel. Ask them to change it in [Account Settings](/functions/home/setting.md) after signing in.

## Create or Edit a User

1. Select **New User**, or select **Edit** on the user's row.
2. Enter a username and name. Phone and email are optional. For a new user, enter an initial password of at least 8 characters and at most 72 UTF-8 bytes. This field is hidden when editing an existing user.
3. Under **Role Authorization**, select one or more available roles.
4. Select **Submit** to save.

Deletion requires confirmation and cannot be undone from this page. Confirm that the account and its access permissions are no longer needed before deleting it.
