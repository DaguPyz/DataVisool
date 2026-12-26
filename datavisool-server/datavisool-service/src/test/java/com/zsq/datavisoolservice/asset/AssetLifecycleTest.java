/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.alibaba.fastjson.JSON;
import com.zsq.datavisoolservice.config.AppBaseConfig;
import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.mapper.AuthRoleMapper;
import com.zsq.datavisoolservice.model.po.AuthRolePO;
import com.zsq.datavisoolservice.util.MultipartFileUtil;
import com.zsq.datavisoolservice.util.ProjectDataCodecUtil;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AssetLifecycleTest {
    @TempDir Path root;
    private final String previous = AppBaseConfig.ROOT_PATH;
    private final String images = AppBaseConfig.IMAGE_PATH;
    private final String models = AppBaseConfig.MODEL_PATH;
    private JdbcTemplate db;
    private TransactionTemplate tx;
    private AssetFixture fixture;
    private Path file;
    private static final String DATA = "{\"base\":{\"type\":\"BaseImage\"},\"style\":{\"localUrl\":\"/static/images/a.png\"}}";

    @BeforeEach
    void setup() throws Exception {
        AppBaseConfig.ROOT_PATH = root.toString();
        AppBaseConfig.IMAGE_PATH = "/static/images";
        AppBaseConfig.MODEL_PATH = "/static/models";
        file = Files.writeString(Files.createDirectories(root.resolve("static/images")).resolve("a.png"), "image");
        var source = new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        db = new JdbcTemplate(source);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        db.execute("create table image(id bigint primary key, url varchar(255), deleted int, user_id bigint)");
        db.execute("create table project(id bigint primary key, cover varchar(255), deleted int, user_id bigint, data_json clob)");
        db.execute("create table template(id bigint primary key, cover_url varchar(255), deleted int, user_id bigint, template_json clob)");
        db.update("insert into image values(10,'a.png',0,7)");
        db.update("insert into project values(1,null,0,7,?), (2,null,0,8,?), (3,null,0,7,?)", DATA, DATA, DATA);
        fixture = new AssetFixture(db);
        ReflectionTestUtils.setField(fixture.documents, "versions", fixture.versions);
        sync(AssetSource.IMAGE, 10);
    }

    @AfterEach
    void restore() {
        AppBaseConfig.ROOT_PATH = previous;
        AppBaseConfig.IMAGE_PATH = images;
        AppBaseConfig.MODEL_PATH = models;
    }

    private void sync(AssetSource type, long id) {
        tx.executeWithoutResult(status -> fixture.catalog.sync(type, id));
    }

    @Test
    void datedPackagesRegisterAndReclaimOnlyTheirOwnMembers() throws Exception {
        for (AssetKind kind : List.of(AssetKind.COMPONENT, AssetKind.MODEL)) {
            String day = "2026/12/18/";
            String suffix = kind == AssetKind.COMPONENT ? ".js" : ".gltf";
            String entry = "sub/main" + suffix;
            for (String pack : List.of("legacy", day + "first", day + "second")) {
                Files.createDirectories(kind.resolve(pack + "/sub"));
                Files.writeString(kind.resolve(pack + "/" + entry), pack);
                Files.writeString(kind.resolve(pack + "/tex.png"), "texture");
            }
            String single = day + "single" + suffix;
            Files.writeString(kind.resolve(single), "single");
            long first = fixture.versions.register(kind, 7, day + "first/" + entry);
            var texture = fixture.versions.find(kind.hashPath(day + "first/tex.png"));
            assertEquals(first, texture.id());
            assertEquals(day + "first", texture.storage());
            assertEquals(entry, texture.entry());
            assertEquals("tex.png", texture.member());
            assertNull(fixture.versions.find(kind.hashPath(day + "second/tex.png")));
            assertNull(fixture.versions.find(kind.hashPath(single)));
            long second = fixture.versions.register(kind, 8, day + "second/" + entry);
            long legacy = fixture.versions.register(kind, 7, "legacy/" + entry);
            long fileId = fixture.versions.register(kind, 7, single);
            var collector = new AssetReclaimer(db, tx, SystemDatabase.MYSQL.dialect(), true, 0);
            db.update("update asset_version set state='UNUSED',unreferenced_at=0 where id=?", first);
            collector.collect();
            assertFalse(Files.exists(kind.resolve(day + "first")));
            assertEquals("single", Files.readString(kind.resolve(single)));
            db.update("update asset_version set state='UNUSED',unreferenced_at=0 where id=?", fileId);
            collector.collect();
            assertFalse(Files.exists(kind.resolve(single)));
            assertEquals(second, fixture.versions.register(kind, 8, day + "second/" + entry));
            assertEquals(legacy, fixture.versions.register(kind, 7, "legacy/" + entry));
            assertEquals("texture", Files.readString(kind.resolve(day + "second/tex.png")));
        }
    }

    @Test
    void expiredAccessAndPrivateScriptLiteralsAreRejected() throws Exception {
        var expired = new ReleaseAssets.Scope(1, 1, 1, false, java.time.Instant.now().getEpochSecond() - 1, 1);
        assertThrows(AppException.class, expired::check);
        Files.writeString(file, "fetch('/static/images/a.png')");
        var script = new AssetVersions.File(1, 7, AssetKind.IMAGE, "a.png", "a.png", "a.png", "text/javascript", Files.size(file));
        assertThrows(AppException.class, () -> fixture.documents.checkPublishedScript(script, 1));
        String declarations = "{\"canvasManager\":{\"assetDependencies\":{\"badge\":\"/static/images/a.png\"}}}";
        var dependency = fixture.documents.inspect(declarations, false).files().iterator().next();
        assertEquals("$.canvasManager.assetDependencies.badge", dependency.field());
        assertThrows(AppException.class, () -> fixture.documents.inspect(declarations.replace("/static/images/", "/static/lib/"), false));
        assertThrows(AppException.class, () -> fixture.documents.inspect(declarations.replace("/static/images/", "https://example.org/"), false));
    }

    @Test
    void interruptedMigrationResumesWithoutGrantingAnOrphanScreenOrRewritingTheSnapshot() {
        db.update("delete from asset_migration");
        for (var source : AssetSource.values()) {
            if (source == AssetSource.IMAGE || source == AssetSource.PROJECT || source == AssetSource.TEMPLATE) continue;
            db.execute("create table " + source.table(SystemDatabase.MYSQL.dialect()) + "(id bigint primary key)");
        }
        db.execute("""
                create table project_release(id bigint primary key, user_id bigint, group_id bigint,
                    group_main int, project_id bigint, data_json clob, deleted int)
                """);
        String master = JSON.toJSONString(Map.of("projectJson",
                "{\"base\":{\"type\":\"ScreenReference\"},\"style\":{\"screenId\":\"102\"}}"));
        String child = JSON.toJSONString(Map.of("projectJson", ProjectDataCodecUtil.encode(DATA)));
        db.update("insert into project_release values(101,7,123,1,1,?,0),(102,7,123,0,1,?,0),(103,7,123,0,1,?,0)",
                master, child, child);
        var migration = new AssetMigration(fixture.catalog, fixture.releases, fixture.documents, db, tx, SystemDatabase.MYSQL.dialect());
        // Project 2 belongs to user 8 and names user 7's private file. This entire batch must roll back.
        var error = assertThrows(IllegalStateException.class, migration::afterSingletonsInstantiated);
        assertTrue(error.getMessage().contains("PROJECT 记录 2"));
        assertEquals(0, db.queryForObject("select count(*) from asset_ref where holder_type='PROJECT'", Integer.class));
        assertEquals(0, db.queryForObject("select count(*) from asset_migration where stage='READY'", Integer.class));
        assertEquals(1, db.queryForObject("select finished from asset_migration where stage='IMAGE'", Integer.class));
        db.update("update project set data_json='{}' where id=2");
        migration.afterSingletonsInstantiated();
        migration.afterSingletonsInstantiated();
        assertEquals(Set.of(101L, 102L), new HashSet<>(fixture.releases.pages(101)));
        assertTrue(fixture.releases.pages(103).isEmpty());
        assertEquals(child, db.queryForObject("select data_json from project_release where id=102", String.class));
        assertEquals(1, db.queryForObject("select count(*) from asset_version", Integer.class));
        assertEquals(1, db.queryForObject("select count(*) from asset_ref where holder_type='RELEASE'", Integer.class));
    }

    @Test
    void migratedAvatarRequiresSelfOrAdministratorAndAnExactUserBinding() throws Exception {
        var table = AssetSource.AVATAR.table(SystemDatabase.MYSQL.dialect());
        db.execute("create table " + table + "(id bigint primary key, avatar varchar(255), deleted int)");
        Files.writeString(Files.createDirectories(AssetKind.AVATAR.root()).resolve("face.png"), "face");
        db.update("insert into " + table + " values(7,'face.png',0)");
        tx.executeWithoutResult(status -> fixture.catalog.backfill(AssetSource.AVATAR, 7));
        String url = fixture.catalog.displayFile(AssetSource.AVATAR, 7);
        assertTrue(url.startsWith("/static/managed/AVATAR/7/"));
        long version = Long.parseLong(url.split("/")[5]);
        var tickets = mock(AssetTickets.class);
        var roles = mock(AuthRoleMapper.class);
        var controller = new AssetController(fixture.versions, tickets, fixture.releases, roles, db, SystemDatabase.MYSQL.dialect());
        when(tickets.user()).thenReturn(null);
        assertEquals(401, controller.managed("AVATAR", 7, version, "/face.png").getStatusCode().value());
        when(tickets.user()).thenReturn(7L);
        assertEquals(200, controller.managed("AVATAR", 7, version, "/face.png").getStatusCode().value());
        when(tickets.user()).thenReturn(8L);
        assertEquals(404, controller.managed("AVATAR", 7, version, "/face.png").getStatusCode().value());
        var admin = new AuthRolePO();
        admin.setName("ROLE_SYSTEM_ADMIN");
        when(roles.getUserRoles(8L)).thenReturn(List.of(admin));
        assertEquals(200, controller.managed("AVATAR", 7, version, "/face.png").getStatusCode().value());
        assertEquals(404, controller.managed("AVATAR", 8, version, "/face.png").getStatusCode().value());
        db.update("update " + table + " set deleted=1 where id=7");
        tx.executeWithoutResult(status -> fixture.catalog.detachDeleted(AssetSource.AVATAR, List.of(7L)));
        assertEquals(404, controller.managed("AVATAR", 7, version, "/face.png").getStatusCode().value());
    }

    private void removeImage() {
        tx.executeWithoutResult(status -> {
            db.update("update image set deleted=1 where id=10");
            fixture.catalog.sync(AssetSource.IMAGE, 10);
        });
    }

    @Test
    void fixedReferencesAndExplicitTemplateReuseSurviveRemovalButGuessedUrlsFail() {
        db.update("insert into template values(6,null,0,7,?)", DATA);
        sync(AssetSource.TEMPLATE, 6);
        sync(AssetSource.PROJECT, 1);
        removeImage();
        sync(AssetSource.PROJECT, 1);
        assertThrows(AppException.class, () -> sync(AssetSource.PROJECT, 2));
        assertThrows(AppException.class, () -> sync(AssetSource.PROJECT, 3));
        String view = fixture.catalog.displayContent(AssetSource.TEMPLATE, 6, DATA);
        assertTrue(view.contains("/static/managed/TEMPLATE/6/"));
        db.update("update project set data_json=? where id in (2,3)", view);
        assertThrows(AppException.class, () -> sync(AssetSource.PROJECT, 2));
        sync(AssetSource.PROJECT, 3);
        assertFalse(db.queryForObject("select data_json from project where id=3", String.class).contains("managed"));
        assertTrue(fixture.catalog.retained(7, List.of("3"), AssetKind.IMAGE, "a.png"));
        assertFalse(fixture.catalog.retained(8, List.of("3"), AssetKind.IMAGE, "a.png"));
        assertEquals(3, db.queryForObject("select count(*) from asset_ref", Integer.class));
    }

    @Test
    void oldUrlsAndCompressedMediaRewriteWithoutChangingExternalLinksOrBusinessText() {
        var parser = new AssetDocument("https://old.example");
        String content = """
                {"base":{"type":"BaseVideo"},"style":{"poster":"static/images/a.png",
                "src":"https://old.example/static/images/a.png","href":"https://external.example/static/images/a.png"},
                "text":"/static/images/a.png","script":"return '/static/images/a.png'"}
                """;
        var bundle = JSON.toJSONString(Map.of("projectJson", ProjectDataCodecUtil.encode(content)));
        String result = parser.rewrite(bundle, true, item -> "/approved");
        String body = ProjectDataCodecUtil.decode(JSON.parseObject(result).getString("projectJson"));
        assertEquals(2, body.split("/approved", -1).length - 1);
        assertTrue(body.contains("https://external.example/static/images/a.png"));
        assertTrue(body.contains("return '/static/images/a.png'"));
        assertTrue(body.contains("\"text\":\"/static/images/a.png\""));
    }

    @Test
    void missingFileAndOwnershipConflictStopBackfillAndRollBackProgress() throws Exception {
        db.update("insert into image values(11,'a.png',0,8)");
        assertThrows(AppException.class, () -> tx.executeWithoutResult(status -> fixture.catalog.backfill(AssetSource.IMAGE, 11)));
        Files.delete(file);
        assertThrows(AppException.class, () -> tx.executeWithoutResult(status -> fixture.catalog.backfill(AssetSource.PROJECT, 1)));
        assertEquals(1, db.queryForObject("select count(*) from asset_ref", Integer.class));
    }

    @Test
    void onlyRegisteredMembersAreReadableAndSymlinksAndEncodedTraversalFail() throws Exception {
        Path pack = Files.createDirectories(root.resolve("static/models/test"));
        Files.writeString(pack.resolve("scene.gltf"), "{}");
        Files.writeString(pack.resolve("tex.png"), "texture");
        Files.createSymbolicLink(pack.resolve("symlink.png"), file);
        long id = fixture.versions.register(AssetKind.MODEL, 7, "test/scene.gltf");
        Files.writeString(pack.resolve("unexpected.png"), "not registered");
        assertNotNull(fixture.versions.find(AssetKind.MODEL.hashPath("test/tex.png")));
        assertNull(fixture.versions.find(AssetKind.MODEL.hashPath("test/unexpected.png")));
        assertNull(fixture.versions.find(AssetKind.MODEL.hashPath("test/symlink.png")));
        assertFalse(AssetVersions.runtimeMember(AssetKind.COMPONENT, "docs/private.json"));
        assertFalse(AssetVersions.runtimeMember(AssetKind.COMPONENT, "index.js.map"));
        assertTrue(id > 0);
        for (String value : List.of("../a.png","%2e%2e/a.png","a\\b.png","test//a.png","test/symlink.png"))
            assertThrows(AppException.class, () -> AssetKind.MODEL.resolve(value));
        for (String value : List.of("%2e%2e/a.png", "%252e%252e/a.png", "abc%2F..%2Fa"))
            assertThrows(AppException.class, () -> fixture.documents.inspect(DATA.replace("a.png", value), false));
    }

    @Test
    void rollbackCleansOnlyTheNewFileAndRestoresReferences() throws Exception {
        tx.executeWithoutResult(status -> {
            MultipartFileUtil.saveFile(new MockMultipartFile("file", "new.png", "image/png", new byte[]{1}),
                    file.getParent().toString(), null, 10L, new String[]{".png"});
            removeImage();
            status.setRollbackOnly();
        });
        assertEquals(1, AssetFixture.storedItems(file.getParent()));
        assertEquals("image", Files.readString(file));
        assertEquals("ACTIVE", db.queryForObject("select state from asset_version", String.class));
        assertEquals(1, db.queryForObject("select count(*) from asset_ref", Integer.class));
    }

    @Test
    void dryRunGracePeriodAndInterruptedDeletionAreIdempotent() {
        removeImage();
        new AssetReclaimer(db, tx, SystemDatabase.MYSQL.dialect(), false, 0).collect();
        new AssetReclaimer(db, tx, SystemDatabase.MYSQL.dialect(), true, 168).collect();
        assertTrue(Files.exists(file));
        db.update("update asset_version set state='DELETING'");
        assertThrows(AppException.class, () -> sync(AssetSource.PROJECT, 1));
        var task = new AssetReclaimer(db, tx, SystemDatabase.MYSQL.dialect(), true, 0);
        task.collect();
        task.collect();
        assertFalse(Files.exists(file));
        assertEquals(0, db.queryForObject("select count(*) from asset_version", Integer.class));
    }

    @Test
    void parallelCollectorsCannotRemoveFilesRetainedByAnActiveRelease() throws Exception {
        tx.executeWithoutResult(status -> fixture.catalog.publish(100, 1, 1, 7,
                JSON.toJSONString(Map.of("projectJson", DATA)), false));
        removeImage();
        var task = new AssetReclaimer(db, tx, SystemDatabase.MYSQL.dialect(), true, 0);
        task.collect();
        assertTrue(Files.exists(file));
        tx.executeWithoutResult(status -> fixture.catalog.removePage(100));
        var pool = Executors.newFixedThreadPool(2);
        try {
            var futures = pool.invokeAll(List.<Callable<Void>>of(() -> { task.collect(); return null; },
                    () -> { task.collect(); return null; }));
            for (var future : futures) future.get(10, TimeUnit.SECONDS);
        } finally { pool.shutdownNow(); }
        assertFalse(Files.exists(file));
        assertEquals(0, db.queryForObject("select count(*) from asset_ref", Integer.class));
    }
}
