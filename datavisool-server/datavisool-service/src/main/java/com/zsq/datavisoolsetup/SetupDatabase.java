/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.net.URI;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Locale;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.regex.Pattern;

record SetupDatabase(String type, String host, Integer port, String database, String username, String password,
                     boolean trustServerCertificate) {
    static final String DRIVER = "spring.datasource.driver-class-name";
    static final String DRUID = "spring.datasource.druid.";
    private static final Pattern ENV_REFERENCE = Pattern.compile("\\$\\{([A-Za-z_][A-Za-z_0-9]*)}");

    ConnectionSettings resolve(ConfigurableEnvironment environment) {
        SystemDatabase engine;
        try {
            engine = SystemDatabase.valueOf(type == null ? "" : type.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new SetupFailure("invalid_database_type");
        }
        String hostName = host == null ? "" : host.strip();
        if (hostName.indexOf(':') >= 0 && !hostName.startsWith("[")) hostName = "[" + hostName + "]";
        if (hostName.isEmpty() || !validHost(hostName)) throw new SetupFailure("invalid_host");
        if (port == null || port < 1 || port > 65535) throw new SetupFailure("invalid_port");
        if (database == null || database.isBlank() || database.indexOf('\0') >= 0) {
            throw new SetupFailure("invalid_database_name");
        }
        if (username == null || username.isBlank() || username.indexOf('\0') >= 0 || username.contains("${")) {
            throw new SetupFailure("invalid_database_user");
        }
        String rawPassword = password == null ? "" : password;
        String resolved = resolvePassword(rawPassword, environment);
        if (engine == SystemDatabase.SQLSERVER && (database.contains("${") || database.strip().length() > 128)) {
            throw new SetupFailure("invalid_database_name");
        }
        String url = engine.jdbcUrl(hostName, port, database.strip(), trustServerCertificate);
        return new ConnectionSettings(engine, url, username.strip(), rawPassword, resolved);
    }

    private static boolean validHost(String host) {
        try {
            URI uri = URI.create("http://" + host);
            return host.equals(uri.getHost()) && !host.contains("%");
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    static String resolvePassword(String rawPassword, ConfigurableEnvironment environment) {
        var matcher = ENV_REFERENCE.matcher(rawPassword);
        if (matcher.matches()) {
            Object value = environment.getSystemEnvironment().get(matcher.group(1));
            if (value != null) return value.toString();
            throw new SetupFailure("missing_environment_variable", matcher.group(1));
        }
        return rawPassword;
    }

    static void bindResolvedPassword(ConfigurableEnvironment environment, String password) {
        // Spring resolves placeholders recursively in String properties. The password has already
        // been resolved once from the setup file. A CharSequence still binds as a literal String.
        environment.getPropertySources().addFirst(new MapPropertySource("setupDatabasePassword",
                Map.of(DRUID + "password", new StringBuilder(password))));
    }

    record ConnectionSettings(SystemDatabase engine, String url, String username, String rawPassword, String resolvedPassword) {
        Map<String, String> properties() {
            return Map.of(DRIVER, engine.driver(), DRUID + "url", url, DRUID + "username", username, DRUID + "password", rawPassword);
        }

        String inspect() {
            Properties credentials = new Properties();
            credentials.setProperty("user", username);
            credentials.setProperty("password", resolvedPassword);
            if (engine == SystemDatabase.SQLSERVER) {
                credentials.setProperty("loginTimeout", "5");
                credentials.setProperty("socketTimeout", "5000");
            } else if (engine == SystemDatabase.MYSQL) {
                credentials.setProperty("connectTimeout", "5000");
                credentials.setProperty("socketTimeout", "5000");
            } else {
                credentials.setProperty("connectTimeout", "5");
                credentials.setProperty("socketTimeout", "5");
            }
            try (var connection = DriverManager.getConnection(url, credentials)) {
                Set<String> tables = SystemDatabase.tableNames(connection);
                tables.remove("migration_history");
                if (tables.isEmpty()) return "empty";
                if (tables.containsAll(Set.of("user", "local_auth", "project"))) {
                    // Confirm the catalog contains the account schema used by DataVisool.
                    try (var statement = connection.createStatement();
                         var account = statement.executeQuery("select a.password from " + engine.dialect().userTable() + " u"
                                 + " join local_auth a on a.user_id = u.id where u.username = 'admin'")) {
                        if (account.next()) {
                            String hash = account.getString(1);
                            if (hash != null && hash.startsWith("$2")) return "existing";
                        }
                    }
                }
                throw new SetupFailure("incompatible_database");
            } catch (SQLException e) {
                throw new SetupFailure(connectionError(e));
            }
        }

        private static String connectionError(SQLException e) {
            String state = e.getSQLState();
            if ("3F000".equals(state)) return "invalid_database_schema";
            if (e.getErrorCode() == 18456 || e.getErrorCode() == 229) return "database_access_denied";
            if (e.getErrorCode() == 4060) return "database_open_failed";
            for (Throwable cause = e; cause != null; cause = cause.getCause()) {
                if (cause instanceof javax.net.ssl.SSLException) return "database_tls_failed";
            }
            if ("3D000".equals(state) || e.getErrorCode() == 1049) return "database_not_found";
            if (state != null && state.startsWith("28")) return "database_access_denied";
            if (e.getErrorCode() == 1044 || "42501".equals(state)) return "database_access_denied";
            return "database_unreachable";
        }
    }
}
