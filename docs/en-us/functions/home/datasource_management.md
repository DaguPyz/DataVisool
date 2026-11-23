# Data Source Management

The **Data Source Management** group in the Web sidebar contains the Database Management and API Management pages. Use these pages to save connection settings that can be reused in projects.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Web database connection form](../../assets/web-2026-10/home-datasource.webp)

## Database Management

MySQL, PostgresSQL, Oracle, and SQLServer are supported. Save the database type, connection address, and account details, then test the connection from its data source card. You can also edit, copy, or delete the connection.

The form also includes an optional **Allow Stored Procedures, Functions, and SQL Scripts** switch. When enabled, the data source card displays an SQL script indicator. SQL run through a database connection in a project must still begin with `SELECT`; do not rely on this switch to execute write statements or other non-query statements.

See [Database Management](/functions/home/database.md) for field details and limitations.

## API Management

A shared API configuration includes a name, request URL, method, headers, and parameters. Test a request in the editor and review its response. The list supports search, pagination, copy, and delete.

See [API Management](/functions/home/api.md) for the steps.
