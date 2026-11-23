# Database Management

Database Management creates database connections that can be reused in projects. Open **Data Source Management** in the left sidebar, then select **Database Management**.

> **Screenshot note:** This screenshot comes from the October 2026 Web guide.

![Web form for adding a database connection](../../assets/web-2026-10/home-datasource.webp)

## Supported Databases

- MySQL
- PostgresSQL
- Oracle
- SQLServer

## Create a Connection

Select **New Data Source** and enter the database type, display name, IP address or domain, port, username, password, and database name. URL, description, and the **Allow Stored Procedures, Functions, and SQL Scripts** switch are optional. After saving, the data source appears as a card in the list.

If the URL is blank for Oracle, enter the service name as the database name, for example `FREEPDB1`. If you use an SID, enter the corresponding JDBC address in the URL field.

From a card, you can edit, copy, test, or delete the connection. Connection tests run against a saved data source. The list supports name search and pagination.

## SQL Execution Limit

When a project runs SQL through a database connection, the statement must currently begin with `SELECT`. Although the form provides an **Allow Stored Procedures, Functions, and SQL Scripts** switch, this does not mean that write statements or other non-query statements can run. Use statements that begin with `SELECT` for queries.
