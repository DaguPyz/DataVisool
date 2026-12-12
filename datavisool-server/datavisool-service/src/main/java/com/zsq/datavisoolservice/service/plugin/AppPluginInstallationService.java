/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.plugin;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zsq.datavisoolservice.config.AppBaseConfig;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.global.AppStatusCode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.FileSystemUtils;
import org.springframework.util.unit.DataSize;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriUtils;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.function.BooleanSupplier;

import static com.zsq.datavisoolservice.service.plugin.PluginPackageStorage.invalid;
import static java.nio.file.LinkOption.NOFOLLOW_LINKS;
import static java.nio.file.StandardCopyOption.ATOMIC_MOVE;

@Service
public class AppPluginInstallationService {
    public record PackageEntry(JsonNode manifest, String entryUrl) {}
    public record Installation(String pluginId, String pluginVersion, boolean enabled, JsonNode manifest, String entryUrl,
                               @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime createTime,
                               @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime updateTime) {}

    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final TransactionTemplate transaction;
    private final PluginPackageStorage storage;

    @Autowired
    public AppPluginInstallationService(JdbcTemplate db, ObjectMapper json, PlatformTransactionManager manager,
            AppBaseConfig config, @Value("${datavisool.file.app-plugin-max-size:32MB}") DataSize uploadLimit,
            @Value("${datavisool.file.app-plugin-expanded-max-size:128MB}") DataSize expandedLimit) {
        this(db, json, manager, new PluginPackageStorage(config.getAppPluginsPath(), uploadLimit.toBytes(), expandedLimit.toBytes()));
    }

    AppPluginInstallationService(JdbcTemplate db, ObjectMapper json, PlatformTransactionManager manager, PluginPackageStorage storage) {
        this.db = db;
        this.json = json;
        this.storage = storage;
        this.transaction = new TransactionTemplate(manager);
        // Do not release the publication lock until the installation record is committed.
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public PackageEntry install(MultipartFile file) throws IOException {
        return upload(null, file);
    }

    public PackageEntry update(String id, MultipartFile file) throws IOException {
        return upload(id, file);
    }

    private PackageEntry upload(String expectedId, MultipartFile file) throws IOException {
        try (var stage = storage.staging()) {
            String raw = storage.unpack(file, stage);
            JsonNode manifest = json.readTree(raw);
            String id = manifest.get("id").textValue();
            String version = manifest.get("version").textValue();
            if (expectedId != null && !expectedId.equals(id)) throw invalid("新版本清单 ID 与已安装插件不符");
            String key = "app-plugins/" + id + "/" + version + "/";
            PackageEntry entry = entry(manifest, key);
            storage.locked(() -> {
                boolean installed = exists(id);
                boolean first = expectedId == null;
                if (first && installed) throw invalid("插件已安装，请上传新版本");
                if (!first && !installed) throw notFound();
                Files.createDirectories(storage.published);
                Path owner = storage.published.resolve(id);
                Path target = first ? owner : owner.resolve(version);
                if (Files.exists(target, NOFOLLOW_LINKS)) throw invalid("插件目录或版本已发布，无法覆盖");
                Path source = stage.content();
                if (first) {
                    // Publish the owner directory as one unit, including on a case-insensitive filesystem.
                    source = Files.createDirectory(stage.path().resolve("versions"));
                    Files.move(stage.content(), source.resolve(version), ATOMIC_MOVE);
                }
                Files.move(source, target, ATOMIC_MOVE);
                try {
                    transaction.executeWithoutResult(status -> {
                        if (first) {
                            db.update("insert into app_plugin_installation (plugin_id, plugin_version, manifest_json, storage_key) values (?,?,?,?)",
                                    id, version, raw, key);
                        } else {
                            requireOne(db.update("update app_plugin_installation set plugin_version=?, manifest_json=?, storage_key=? where plugin_id=?",
                                    version, raw, key, id));
                        }
                    });
                } catch (RuntimeException failure) {
                    // If the connection failed during COMMIT, verify the durable record before removing its files.
                    try {
                        if (!keepPublishedFiles(failure, false, () -> pointsTo(id, key))) {
                            Files.move(target, source, ATOMIC_MOVE);
                        }
                    } catch (Exception recovery) { failure.addSuppressed(recovery); }
                    throw failure;
                }
                return null;
            });
            return entry;
        }
    }

    public List<PackageEntry> enabled() {
        return db.query("select manifest_json, storage_key from app_plugin_installation where enabled=1 order by plugin_id",
                (row, i) -> readEntry(row));
    }

    public List<Installation> list() {
        return db.query("select * from app_plugin_installation order by plugin_id", (row, i) -> installation(row));
    }

    public Installation get(String id) {
        return db.query("select * from app_plugin_installation where plugin_id=?", (row, i) -> installation(row), id)
                .stream().findFirst().orElseThrow(AppPluginInstallationService::notFound);
    }

    public void setEnabled(String id, boolean enabled) throws IOException {
        storage.locked(() -> {
            transaction.executeWithoutResult(status -> {
                if (!exists(id)) throw notFound();
                db.update("update app_plugin_installation set enabled=? where plugin_id=?", enabled ? 1 : 0, id);
            });
            return null;
        });
    }

    public void uninstall(String id) throws IOException {
        storage.locked(() -> {
            // Use the stored, protocol-validated ID for all filesystem operations.
            Installation installed = get(id);
            Path owner = storage.published.resolve(installed.pluginId());
            Path retired = storage.privatePath().resolve("uninstall-" + UUID.randomUUID());
            try {
                transaction.executeWithoutResult(status -> {
                    requireOne(db.update("delete from app_plugin_installation where plugin_id=?", id));
                    try { Files.move(owner, retired, ATOMIC_MOVE); }
                    catch (IOException e) { throw new UncheckedIOException(e); }
                });
            } catch (RuntimeException failure) {
                if (Files.exists(retired, NOFOLLOW_LINKS)) {
                    try {
                        if (keepPublishedFiles(failure, true, () -> exists(id))) {
                            Files.move(retired, owner, ATOMIC_MOVE);
                        } else {
                            FileSystemUtils.deleteRecursively(retired);
                        }
                    } catch (IOException recovery) { failure.addSuppressed(recovery); }
                }
                throw failure;
            }
            FileSystemUtils.deleteRecursively(retired);
            return null;
        });
    }

    private boolean exists(String id) {
        return db.queryForObject("select count(*) from app_plugin_installation where plugin_id=?", Integer.class, id) != 0;
    }

    private boolean pointsTo(String id, String key) {
        return db.queryForList("select storage_key from app_plugin_installation where plugin_id=?", String.class, id).contains(key);
    }

    private static boolean keepPublishedFiles(RuntimeException failure, boolean beforeCommit, BooleanSupplier readRecord) {
        if (!(failure instanceof TransactionSystemException)) return beforeCommit;
        try { return readRecord.getAsBoolean(); }
        catch (RuntimeException unavailable) {
            failure.addSuppressed(unavailable);
            return true;
        }
    }

    private Installation installation(ResultSet row) throws SQLException {
        PackageEntry entry = readEntry(row);
        return new Installation(row.getString("plugin_id"), row.getString("plugin_version"), row.getBoolean("enabled"),
                entry.manifest(), entry.entryUrl(), row.getObject("create_time", LocalDateTime.class),
                row.getObject("update_time", LocalDateTime.class));
    }

    private PackageEntry readEntry(ResultSet row) throws SQLException {
        try { return entry(json.readTree(row.getString("manifest_json")), row.getString("storage_key")); }
        catch (JsonProcessingException e) { throw new SQLException("无法读取已安装插件清单", e); }
    }

    private static PackageEntry entry(JsonNode manifest, String key) {
        String path = manifest.get("entry").textValue();
        if (path.startsWith("./")) path = path.substring(2);
        return new PackageEntry(manifest, UriUtils.encodePath("/static/" + key + path, StandardCharsets.UTF_8));
    }

    private static AppException notFound() { return new AppException(AppStatusCode.NOT_FOUND, "插件未安装"); }
    private static void requireOne(int count) { if (count != 1) throw notFound(); }
}
