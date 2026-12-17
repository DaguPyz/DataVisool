/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.plugin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.zsq.datavisoolservice.config.AppBaseConfig;
import com.zsq.datavisoolservice.config.SecurityConfig;
import com.zsq.datavisoolservice.config.StaticSourceInterceptor;
import com.zsq.datavisoolservice.controller.AppPluginController;
import com.zsq.datavisoolservice.global.GlobalExceptionHandler;
import com.zsq.datavisoolservice.model.auth.User;
import com.zsq.datavisoolservice.service.impl.JwtRevocationService;
import com.zsq.datavisoolservice.util.JwtUtils;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.convert.ApplicationConversionService;
import org.springframework.context.annotation.*;
import org.springframework.core.convert.ConversionService;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.util.FileSystemUtils;
import org.springframework.web.context.WebApplicationContext;

import javax.sql.DataSource;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringJUnitWebConfig(AppPluginInstallationTest.Config.class)
class AppPluginInstallationTest {
    static final String API = "/api/app-plugins";
    static final String ID = "acme.sales-chart";
    static final String DESCRIPTION = "在画布中用条形图展示销售数据。";
    static final Path SAMPLE = Path.of("../../script/verification/fixtures/plugin-package/sales-chart");
    static final ObjectMapper JSON = new ObjectMapper();
    static final String MYSQL = System.getenv("DV_PLUGIN_TEST_MYSQL_URL");
    @TempDir static Path root;
    static boolean schemaCreated;
    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate db;
    MockMvc mvc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("datavisool.resource-path.root", () -> root.toString());
        registry.add("datavisool.file.app-plugin-max-size", () -> "32KB");
        registry.add("datavisool.file.app-plugin-expanded-max-size", () -> "64KB");
    }

    @BeforeAll
    static void schema(@Autowired DataSource ds) throws Exception {
        new ResourceDatabasePopulator(new ClassPathResource("migration/mysql/V2026.11.6.1__auth_revoked_token.sql")).execute(ds);
        var migration = new ClassPathResource("migration/mysql/V2026.12.5.1__app_plugin_installation.sql");
        if (MYSQL != null) {
            new ResourceDatabasePopulator(migration).execute(ds);
        } else {
            // H2 binds varchar parameters to native JSON as JSON strings. Exercise MySQL JSON with the same suite separately.
            String ddl = migration.getContentAsString(StandardCharsets.UTF_8)
                    .replace("COLLATE utf8mb4_bin", "").replace("manifest_json JSON", "manifest_json LONGTEXT");
            new ResourceDatabasePopulator(new ByteArrayResource(ddl.getBytes(StandardCharsets.UTF_8))).execute(ds);
        }
        schemaCreated = true;
    }

    @AfterAll
    static void removeTestTables(@Autowired JdbcTemplate jdbc) {
        if (schemaCreated) {
            jdbc.execute("drop table app_plugin_installation");
            jdbc.execute("drop table auth_revoked_token");
        }
    }

    @BeforeEach
    void setup() throws Exception {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean("springSecurityFilterChain", Filter.class)).build();
        db.update("delete from app_plugin_installation");
        FileSystemUtils.deleteRecursively(root.resolve("app-plugins"));
    }

    @Test
    void manageAndRestorePublishedPackagesThroughHttp() throws Exception {
        var first = packageFile("1.0.0", "./esm/entry.js", Map.of());
        JsonNode descriptor = ok(upload(API, first));
        String oldUrl = descriptor.get("entryUrl").asText();
        assertEquals("/static/app-plugins/acme.sales-chart/1.0.0/esm/entry.js", oldUrl);
        assertEquals(2, descriptor.size());
        assertEquals(DESCRIPTION, descriptor.at("/manifest/description").asText());
        assertEquals("./esm/bars.svg", descriptor.at("/manifest/logo/src").asText());
        assertEquals(descriptor, ok(get(API + "/enabled")).get(0));
        db.update("update app_plugin_installation set create_time='2025-03-01 12:34:56' where plugin_id=?", ID);
        String created = ok(get(API + "/" + ID + "/detail").header("Authorization", token("system"))).get("createTime").asText();
        assertEquals("2025-03-01T12:34:56", created);
        mvc.perform(get(oldUrl.replace("esm/entry.js", "manifest.json"))).andExpect(status().isNotFound());
        mvc.perform(get(oldUrl.replace("entry.js", "entry.js.map"))).andExpect(status().isNotFound());
        for (String asset : List.of("entry.js", "view.js", "chart.css", "bars.svg")) {
            mvc.perform(get(oldUrl.replace("entry.js", asset))).andExpect(status().isOk())
                    .andExpect(content().bytes(Files.readAllBytes(SAMPLE.resolve("esm/" + asset))));
        }
        ok(setEnabled(false).header("Authorization", token("system")));
        assertTrue(ok(get(API + "/enabled")).isEmpty());
        mvc.perform(get(oldUrl.replace("entry.js", "bars.svg"))).andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("image/svg+xml"));
        var next = packageFile("1.1.0", "./esm/入口 文件.mjs", Map.of("esm/入口 文件.mjs", "export function activate() {}"));
        String url = ok(upload(API + "/" + ID + "/versions", next)).get("entryUrl").asText();
        var current = ok(get(API).header("Authorization", token("system"))).get(0);
        assertEquals("1.1.0", current.get("pluginVersion").asText());
        assertEquals(DESCRIPTION, current.at("/manifest/description").asText());
        assertFalse(current.get("enabled").asBoolean());
        assertEquals(created, current.get("createTime").asText());
        assertEquals("app-plugins/acme.sales-chart/1.1.0/", db.queryForObject("select storage_key from app_plugin_installation", String.class));
        mvc.perform(get(java.net.URI.create(url))).andExpect(status().isOk()).andExpect(content().string("export function activate() {}"))
                .andExpect(result -> assertTrue(result.getResponse().getContentType().contains("javascript")));
        mvc.perform(get(oldUrl)).andExpect(status().isOk());
        ok(setEnabled(true).header("Authorization", token("system")));
        assertEquals(url, ok(get(API + "/enabled")).get(0).get("entryUrl").asText());
        ok(post(API + "/" + ID + "/uninstall").header("Authorization", token("system")));
        assertTrue(ok(get(API + "/enabled")).isEmpty());
        mvc.perform(get(oldUrl)).andExpect(status().isNotFound());
        mvc.perform(get(java.net.URI.create(url))).andExpect(status().isNotFound());
        assertFalse(Files.exists(root.resolve("app-plugins/" + ID)));
        ok(upload(API, first));
    }

    @Test
    void onlySystemAdminCanManageGlobalPlugins() throws Exception {
        var zip = packageFile("1.0.0", "./esm/entry.js", Map.of());
        assertNotEquals(200, response(multipart(API).file(zip)).get("code").asInt());
        for (String role : List.of("user", "admin")) {
            String bearer = token(role);
            for (var request : List.of(multipart(API).file(zip), multipart(API + "/" + ID + "/versions").file(zip),
                    get(API), get(API + "/" + ID + "/detail"), setEnabled(false),
                    post(API + "/" + ID + "/uninstall"))) {
                assertEquals(10003, response(request.header("Authorization", bearer)).get("code").asInt());
            }
        }
        assertTrue(ok(get(API + "/enabled")).isEmpty());
        assertFalse(Files.exists(root.resolve("app-plugins/" + ID)));
    }

    @Test
    void invalidArchivesAndSizeLimitsLeaveNoPublication() throws Exception {
        for (var zip : List.of(
                packageFile("1.0.0", "./missing.js", Map.of()),
                packageFile("1.0.0", "./esm/entry.js", Map.of("esm/entry.js", "export const value = 1")),
                packageFile("1.0.0", "./esm/entry.js", Map.of("../outside", "invalid")),
                packageFile("1.0.0", "./esm/entry.js", Map.of("asset.txt", "x".repeat(70 * 1024))),
                new MockMultipartFile("file", new byte[33 * 1024]),
                new MockMultipartFile("file", new byte[]{1, 2, 3}))) {
            assertEquals(10001, response(upload(API, zip)).get("code").asInt());
            assertClean();
        }
        assertTrue(ok(get(API + "/enabled")).isEmpty());
        assertFalse(Files.exists(root.resolve("app-plugins/" + ID)));
    }

    @Test
    void databaseAndPublicationFailuresPreservePreviousVersionAndAllowRetry() throws Exception {
        var v1 = packageFile("1.0.0", "./esm/entry.js", Map.of());
        var v2 = packageFile("2.0.0", "./esm/entry.js", Map.of());
        String update = API + "/" + ID + "/versions";
        Path owner = root.resolve("app-plugins/" + ID);
        db.execute("alter table app_plugin_installation add constraint reject_version check (plugin_version <> '2.0.0')");
        try {
            assertNotEquals(200, response(upload(API, v2)).get("code").asInt());
            assertFalse(Files.exists(owner));
            assertTrue(ok(get(API + "/enabled")).isEmpty());
            JsonNode before = ok(upload(API, v1));
            assertNotEquals(200, response(upload(update, v2)).get("code").asInt());
            assertFalse(Files.exists(owner.resolve("2.0.0")));
            assertEquals(before, ok(get(API + "/enabled")).get(0));
            mvc.perform(get(before.get("entryUrl").asText())).andExpect(status().isOk());
            assertNotEquals(200, response(upload(API, v1)).get("code").asInt());
            assertNotEquals(200, response(upload(update, v1)).get("code").asInt());
            assertNotEquals(200, response(upload(API + "/other/versions", v2)).get("code").asInt());
            Path occupied = Files.createDirectory(owner.resolve("2.0.0"));
            assertNotEquals(200, response(upload(update, v2)).get("code").asInt());
            assertTrue(Files.isDirectory(occupied));
            assertEquals(before, ok(get(API + "/enabled")).get(0));
            Files.delete(occupied);
            assertClean();
        } finally {
            db.execute("alter table app_plugin_installation drop constraint reject_version");
        }
        ok(upload(update, v2));
        assertClean();
    }

    @Test
    void concurrentInstallersPublishExactlyOneVersion() throws Exception {
        var zip = packageFile("1.0.0", "./esm/entry.js", Map.of());
        var pool = Executors.newFixedThreadPool(2);
        try {
            Callable<Integer> install = () -> response(upload(API, zip)).get("code").asInt();
            var results = pool.invokeAll(List.of(install, install));
            assertEquals(List.of(200, 10001), java.util.stream.Stream.of(results.get(0).get(), results.get(1).get()).sorted().toList());
            assertEquals(1, ok(get(API + "/enabled")).size());
            assertClean();
        } finally { pool.shutdownNow(); }
    }

    @Test
    void refusedUninstallRestoresAllPublishedFiles() throws Exception {
        var installed = ok(upload(API, packageFile("1.0.0", "./esm/entry.js", Map.of())));
        String collation = MYSQL == null ? "" : " collate utf8mb4_bin";
        db.execute("create table plugin_test_reference (plugin_id varchar(128)" + collation
                + ", foreign key (plugin_id) references app_plugin_installation(plugin_id))");
        try {
            db.update("insert into plugin_test_reference values (?)", ID);
            assertNotEquals(200, response(post(API + "/" + ID + "/uninstall").header("Authorization", token("system"))).get("code").asInt());
            assertEquals(installed, ok(get(API + "/enabled")).get(0));
            mvc.perform(get(installed.get("entryUrl").asText())).andExpect(status().isOk());
            assertClean();
        } finally { db.execute("drop table plugin_test_reference"); }
        ok(post(API + "/" + ID + "/uninstall").header("Authorization", token("system")));
    }

    void assertClean() throws Exception {
        try (var paths = Files.list(root.resolve(".app-plugin-work"))) {
            assertEquals(List.of(), paths.map(p -> p.getFileName().toString())
                    .filter(name -> !name.equals("publication.lock")).toList());
        }
    }

    static MockHttpServletRequestBuilder setEnabled(boolean enabled) {
        return post(API + "/" + ID + "/enabled").contentType("application/json").content("{\"enabled\":" + enabled + "}");
    }

    static RequestBuilder upload(String url, MockMultipartFile file) {
        return multipart(url).file(file).header("Authorization", token("system"));
    }
    JsonNode response(RequestBuilder request) throws Exception {
        return JSON.readTree(mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
    }
    JsonNode ok(RequestBuilder request) throws Exception {
        JsonNode result = response(request);
        assertEquals(200, result.get("code").asInt(), result.toString());
        return result.get("data");
    }

    static MockMultipartFile packageFile(String version, String entry, Map<String, String> overrides) throws Exception {
        ObjectNode manifest = (ObjectNode) JSON.readTree(SAMPLE.resolve("manifest.json").toFile());
        manifest.put("version", version).put("entry", entry).put("description", DESCRIPTION);
        manifest.putObject("logo").put("type", "image").put("src", "./esm/bars.svg");
        var files = new java.util.LinkedHashMap<String, String>();
        try (var paths = Files.walk(SAMPLE)) {
            for (Path p : paths.filter(Files::isRegularFile).toList()) {
                files.put(SAMPLE.relativize(p).toString().replace('\\','/'), Files.readString(p));
            }
        }
        files.put("manifest.json", manifest.toString());
        files.putAll(overrides);
        var bytes = new ByteArrayOutputStream();
        try (var zip = new ZipOutputStream(bytes)) {
            for (var item : files.entrySet()) {
                zip.putNextEntry(new ZipEntry(item.getKey()));
                zip.write(item.getValue().getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
        }
        return new MockMultipartFile("file", "plugin.zip", "application/zip", bytes.toByteArray());
    }

    static User user(String name) {
        User user = new User();
        user.setUsername(name);
        user.setRoles(List.of(switch (name) {
            case "system" -> "ROLE_SYSTEM_ADMIN"; case "admin" -> "ROLE_ADMIN"; default -> "ROLE_USER";
        }));
        user.setPermissions(List.of());
        return user;
    }
    static String token(String name) { return "Bearer " + JwtUtils.generateToken(user(name)); }

    @Configuration
    @EnableMethodSecurity
    @Import({com.zsq.datavisoolservice.asset.PublicAssetController.class, AppBaseConfig.class, StaticSourceInterceptor.class, GlobalExceptionHandler.class, AppPluginController.class,
            AppPluginInstallationService.class, SecurityConfig.class, JwtRevocationService.class})
    static class Config {
        @Bean DataSource dataSource() {
            return MYSQL == null ? new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "")
                    : new DriverManagerDataSource(MYSQL, System.getenv("DV_PLUGIN_TEST_MYSQL_USER"), System.getenv("DV_PLUGIN_TEST_MYSQL_PASSWORD"));
        }
        @Bean JdbcTemplate jdbcTemplate(DataSource ds) { return new JdbcTemplate(ds); }
        @Bean PlatformTransactionManager transactionManager(DataSource ds) { return new DataSourceTransactionManager(ds); }
        @Bean ObjectMapper objectMapper() { return JSON; }
        @Bean UserDetailsService users() { return AppPluginInstallationTest::user; }
        @Bean static ConversionService conversionService() { return new ApplicationConversionService(); }
    }
}
