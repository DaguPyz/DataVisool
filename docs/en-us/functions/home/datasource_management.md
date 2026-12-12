# Data Source Management

The **Data Source Management** group in the Web sidebar contains the Database Management and API Management pages. Use these pages to save connection settings that can be reused in projects.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Web database connection form](../../assets/web-2026-10/home-datasource.webp)

## Database Management

Data sources support MySQL, PostgreSQL, Oracle, and SQL Server. Test, edit, copy, or delete a connection after saving it.

Enabling **Allow Stored Procedures, Functions, and SQL Scripts** adds an SQL script indicator and lets designer tests run scripts permitted by the database account. Published pages still require statements to start with `SELECT`.

See [Database Management](/functions/home/database.md) for field details and limitations.

## API Management

A shared API configuration includes a name, request URL, method, headers, and parameters. Test a request in the editor and review its response. The list supports search, pagination, copy, and delete.

See [API Management](/functions/home/api.md) for the steps.
