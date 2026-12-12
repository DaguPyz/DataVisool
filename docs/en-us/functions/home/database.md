# Database Management

Database Management creates database connections that can be reused in projects. Open **Data Source Management** in the left sidebar, then select **Database Management**.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Web form for adding a database connection](../../assets/web-2026-10/home-datasource.webp)

## Supported Databases

- MySQL
- PostgreSQL (shown as `PostgresSQL` in the form)
- Oracle
- SQLServer

## Create a Connection

Select **New Data Source** and enter the database type, display name, IP address or domain, port, username, password, and database name. URL, description, and the **Allow Stored Procedures, Functions, and SQL Scripts** switch are optional. After saving, the data source appears as a card in the list.

If the URL is blank for Oracle, enter the service name as the database name, for example `FREEPDB1`. If you use an SID, enter the corresponding JDBC address in the URL field.

Edit, copy, test, or delete saved connections. Search by name, type, or description and page through the results.

## SQL Execution Limit

| Where SQL runs | Allow Stored Procedures, Functions, and SQL Scripts off | On |
| --- | --- | --- |
| Designer SQL test | The backend requires `SELECT` after trimming whitespace | Other SQL scripts can run, subject to the database, driver, and account permissions |
| Published page | Requires a `SELECT` prefix | Still requires a `SELECT` prefix |

With the switch off, the designer accepts statements starting with `WITH`, but the regular execution endpoint rejects them. Start queries intended for published pages with `SELECT`.

**Testing can change data.** Use a read-only database account for queries. Checking the first keyword cannot enforce read-only access.
