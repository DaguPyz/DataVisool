/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.core.env.SimpleCommandLinePropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.FileSystemResource;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class SetupConfigurationTest {
    @TempDir Path directory;

    private static final String TEMPLATE = """
            # 独立部署 🧪
            datavisool.setup.enabled: true
            server:
              port: 18080
            spring:
              datasource:
                driver-class-name: com.mysql.cj.jdbc.Driver
                druid:
                  url: ""
                  username: ""
                  password: "" # 密码原样写入
                  max-active: 20
            """;

    private StandardEnvironment environment(Path file) throws IOException {
        var environment = new StandardEnvironment();
        var properties = new YamlPropertySourceLoader().load("deployment", new FileSystemResource(file));
        properties.forEach(environment.getPropertySources()::addFirst);
        return environment;
    }

    @Test
    void onlyExplicitBlankTemplateEnablesSetup() throws IOException {
        Path file = directory.resolve("application.yml");
        Files.writeString(file, TEMPLATE);
        assertNotNull(SetupConfiguration.find(environment(file)));

        Files.writeString(file, TEMPLATE.replace("datavisool.setup.enabled: true\n", ""));
        assertNull(SetupConfiguration.find(environment(file)));

        Files.writeString(file, TEMPLATE.replace("password: \"\"", "password: '${MISSING_PASSWORD}'"));
        assertNull(SetupConfiguration.find(environment(file)));

        Files.writeString(file, TEMPLATE);
        var overridden = environment(file);
        overridden.getPropertySources().addFirst(new SimpleCommandLinePropertySource("--spring.datasource.druid.username=configured"));
        assertNull(SetupConfiguration.find(overridden));
    }

    @Test
    void preservesDeploymentSettingsAndStoresOnlyTheOriginalPasswordValue() throws IOException {
        Path file = directory.resolve("application.yml");
        for (String password : new String[]{"p'a$s:#\\雪  ${literal}", "${DB_PASSWORD}"}) {
            Files.writeString(file, TEMPLATE);
            var setup = SetupConfiguration.find(environment(file));
            var fields = Map.of(SetupDatabase.DRIVER, "org.postgresql.Driver",
                    SetupDatabase.DRUID + "url", "jdbc:postgresql://localhost:5432/datavisool",
                    SetupDatabase.DRUID + "username", "operator",
                    SetupDatabase.DRUID + "password", password);
            try (var pending = setup.prepare(fields)) {
                assertEquals(TEMPLATE, Files.readString(file));
                pending.commit();
            }
            var saved = new YamlPropertySourceLoader().load("saved", new FileSystemResource(file)).get(0);
            fields.forEach((key, value) -> assertEquals(value, saved.getProperty(key)));
            assertTrue(Files.readString(file).contains("# 独立部署 🧪"));
            assertTrue(Files.readString(file).contains("# 密码原样写入"));
            assertEquals(18080, saved.getProperty("server.port"));
            assertEquals(20, saved.getProperty(SetupDatabase.DRUID + "max-active"));
            assertNull(SetupConfiguration.find(environment(file)));
            var restarted = environment(file);
            assertEquals(password, SetupConfiguration.configuredPassword(restarted));
            SetupDatabase.bindResolvedPassword(restarted, password);
            assertEquals(password, restarted.getProperty(SetupDatabase.DRUID + "password"));
            assertEquals(password, Binder.get(restarted).bind(SetupDatabase.DRUID + "password", String.class).get());
            if (Files.getFileStore(directory).supportsFileAttributeView("posix")) {
                assertEquals(PosixFilePermissions.fromString("rw-------"), Files.getPosixFilePermissions(file));
            }
        }
    }

    @Test
    void concurrentManualChangeIsNotOverwritten() throws IOException {
        Path file = directory.resolve("application.yml");
        Files.writeString(file, TEMPLATE);
        var setup = SetupConfiguration.find(environment(file));
        try (var pending = setup.prepare(Map.of(SetupDatabase.DRUID + "url", "jdbc:mysql://localhost:3306/datavisool"))) {
            var edited = TEMPLATE.replace("18080", "28080");
            Files.writeString(file, edited);
            assertThrows(IOException.class, pending::commit);
            assertEquals(edited, Files.readString(file));
        }
        try (var files = Files.list(directory)) {
            assertEquals(1, files.count());
        }
    }
}
