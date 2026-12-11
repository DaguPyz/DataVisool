/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

import com.zsq.datavisoolservice.DatavisoolServerApplication;
import com.zsq.datavisoolservice.config.ServerPortCheck;
import com.zsq.datavisoolservice.core.migration.DatabaseCheck;
import com.zsq.datavisoolservice.core.migration.DatabaseMigration;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.SmartLifecycle;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.SimpleCommandLinePropertySource;
import org.springframework.web.context.support.StandardServletEnvironment;

import java.io.IOException;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;

public final class SetupBootstrap {
    private static final System.Logger LOG = System.getLogger(SetupBootstrap.class.getName());
    private static final Pattern UNRESOLVED_VARIABLE = Pattern.compile("Could not resolve placeholder '([A-Za-z_][A-Za-z_0-9]*)'");

    private final String[] arguments;
    private ConfigurableEnvironment environment;
    private SetupConfiguration setup;
    private ServletWebServerApplicationContext setupServer;
    private int setupPort;
    private volatile SetupStatus status = SetupStatus.ready();

    private SetupBootstrap(String[] arguments) {
        this.arguments = arguments;
    }

    public static void run(String[] arguments) {
        new SetupBootstrap(arguments).start();
    }

    private void start() {
        try {
            environment = new StandardServletEnvironment();
            environment.getPropertySources().addFirst(new SimpleCommandLinePropertySource(arguments));
            ConfigDataEnvironmentPostProcessor.applyTo(environment);
            setup = SetupConfiguration.find(environment);
        } catch (IOException | RuntimeException error) {
            LOG.log(System.Logger.Level.ERROR, "无法读取部署配置，请检查 config/application.yml。");
            status = SetupStatus.failed("invalid_configuration", null);
            setupServer = SetupWebServer.start(this, arguments, Map.of(
                    "spring.config.location", "optional:classpath:/datavisool-setup-fallback.yml"));
            return;
        }

        ServerPortCheck.verify(environment);
        if (setup != null) {
            status = SetupStatus.required();
            startSetupServer();
            return;
        }
        try {
            SpringApplication app = formalApplication();
            app.addInitializers(context -> {
                var config = context.getEnvironment();
                String password = SetupConfiguration.configuredPassword(config);
                if (password != null) SetupDatabase.bindResolvedPassword(config, SetupDatabase.resolvePassword(password, config));
                DatabaseCheck.dbCheck(config);
            });
            app.run(arguments);
        } catch (RuntimeException error) {
            status = diagnoseStartup(error);
            if ("initial_admin_required".equals(status.error())) throw error;
            startSetupServer();
        }
    }

    private void startSetupServer() {
        setupServer = SetupWebServer.start(this, arguments, setupPort == 0 ? Map.of() : Map.of("server.port", setupPort));
        setupPort = setupServer.getWebServer().getPort();
    }

    private SpringApplication formalApplication() {
        SpringApplication app = new SpringApplication(DatavisoolServerApplication.class);
        app.setMainApplicationClass(DatavisoolServerApplication.class);
        app.addInitializers(context -> context.getBeanFactory().registerSingleton("setupStatus",
                (SetupStatus.Source) this::status));
        return app;
    }

    private static SetupStatus diagnoseStartup(RuntimeException error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof SetupFailure failure) return SetupStatus.failed(failure.getMessage(), failure.detail);
            if (cause instanceof SQLException) return SetupStatus.failed("database_startup_failed", null);
            if (cause.getMessage() != null) {
                var match = UNRESOLVED_VARIABLE.matcher(cause.getMessage());
                if (match.find()) return SetupStatus.failed("missing_environment_variable", match.group(1));
                if (cause.getMessage().contains("DATAVISOOL_ADMIN_PASSWORD")) {
                    return SetupStatus.failed("initial_admin_required", null);
                }
            }
        }
        return SetupStatus.failed("service_startup_failed", null);
    }

    SetupStatus status() {
        return status;
    }

    synchronized String testDatabase(SetupDatabase connection) {
        requireSetup();
        return connection.resolve(environment).inspect();
    }

    synchronized void initialize(SetupDatabase connection, String adminPassword) {
        requireSetup();
        status = SetupStatus.initializing("checking_database");
        Thread worker = new Thread(() -> initializeApplication(connection, adminPassword), "datavisool-initialize");
        // The request thread belongs to the setup web server. Its class loader closes during handoff.
        worker.setContextClassLoader(SetupBootstrap.class.getClassLoader());
        worker.start();
    }

    private void requireSetup() {
        if (!"setup_required".equals(status.status())) throw new SetupFailure("setup_unavailable");
    }

    private void initializeApplication(SetupDatabase connection, String adminPassword) {
        ConfigurableApplicationContext full = null;
        String stage = "checking_database";
        try {
            var database = connection.resolve(environment);
            boolean empty = "empty".equals(database.inspect());
            if (!DatabaseMigration.hasMigrationScripts(database.engine())) {
                throw new SetupFailure("missing_migration_scripts");
            }
            DatabaseMigration.SetupAdminCredential admin = null;
            if (empty) {
                if (!DatabaseMigration.isValidInitialAdminPassword(adminPassword)) {
                    throw new SetupFailure("invalid_admin_password");
                }
                admin = new DatabaseMigration.SetupAdminCredential(adminPassword);
            }
            stage = "saving_configuration";
            try (var pending = setup.prepare(database.properties())) {
                stage = "starting_service";
                status = SetupStatus.initializing(stage);
                full = startFormalService(database, admin);
                stage = "saving_configuration";
                status = SetupStatus.initializing(stage);
                pending.commit();
            }
            status = SetupStatus.ready();
        } catch (Exception error) {
            if (full != null) full.close();
            String code = error instanceof SetupFailure failure ? failure.getMessage() : switch (stage) {
                case "saving_configuration" -> "configuration_write_failed";
                case "starting_service" -> "service_startup_failed";
                default -> "database_startup_failed";
            };
            String detail = error instanceof SetupFailure failure ? failure.detail : null;
            LOG.log(System.Logger.Level.WARNING, "首次设置失败 / " + stage + " / " + code);
            // A startup or write failure after the port handoff must restore the setup listener.
            if (setupServer == null || !setupServer.isActive()) startSetupServer();
            status = new SetupStatus("setup_required", stage, code, detail);
        }
    }

    private ConfigurableApplicationContext startFormalService(SetupDatabase.ConnectionSettings database,
                                                              DatabaseMigration.SetupAdminCredential admin) {
        SpringApplication application = formalApplication();
        application.addInitializers(context -> {
            Map<String, Object> properties = new HashMap<>(database.properties());
            properties.remove(SetupDatabase.DRUID + "password");
            properties.put("datavisool.migration.enable", "true");
            properties.put("server.port", setupPort);
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("firstRunSettings", properties));
            SetupDatabase.bindResolvedPassword(context.getEnvironment(), database.resolvedPassword());
            if (admin != null) {
                context.getBeanFactory().registerSingleton("setupAdminCredential", admin);
            }
            context.getBeanFactory().registerSingleton("setupPortHandoff", new ReleaseSetupPort());
        });
        return application.run(arguments);
    }

    private final class ReleaseSetupPort implements SmartLifecycle {
        @Override
        public void start() {
            setupServer.close();
            setupServer = null;
        }

        @Override
        public void stop() {}

        @Override
        public boolean isRunning() {
            return setupServer == null;
        }

        @Override
        public int getPhase() {
            // All regular beans and migrations are initialized, before Boot starts the HTTP listener.
            return 0;
        }
    }
}
