/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.nio.file.*;
import java.time.Duration;
import java.util.Comparator;
import java.util.List;

/** Claim in SQL first. Writers reject DELETING versions, including after a crash. */
@Service
public class AssetReclaimer {
    private static final Logger log = LoggerFactory.getLogger(AssetReclaimer.class);
    private final JdbcTemplate db;
    private final DatabaseDialect dialect;
    private final TransactionTemplate tx;
    private final boolean enabled;
    private final long retentionMillis;

    public AssetReclaimer(JdbcTemplate db, TransactionTemplate tx, DatabaseDialect dialect,
                          @Value("${datavisool.assets.cleanup-enabled:false}") boolean enabled,
                          @Value("${datavisool.assets.retention-hours:168}") long hours) {
        this.db = db;
        this.dialect = dialect;
        this.tx = tx;
        this.enabled = enabled;
        if (hours < 0) throw new IllegalArgumentException("资源保留时间不能为负数");
        retentionMillis = Duration.ofHours(hours).toMillis();
    }

    record Target(AssetKind kind, String storage, String entry) {}

    @Scheduled(cron = "${datavisool.assets.cleanup-cron:0 15 3 * * *}")
    public void collect() {
        if (db.queryForList("select stage from asset_migration where stage='READY' and finished=1", String.class).isEmpty()) return;
        audit();
        long cutoff = System.currentTimeMillis() - retentionMillis;
        var ids = db.queryForList("""
                select id from asset_version where state='DELETING' or (state='UNUSED' and unreferenced_at<=?)
                order by id
                """, Long.class, cutoff);
        if (!enabled) {
            log.info("资源回收仅检查，候选版本数 {}", ids.size());
            return;
        }
        for (long id : ids) {
            try {
                Target target = tx.execute(status -> claim(id, cutoff));
                if (target == null) continue;
                // A second collector or a restarted process may see DELETING. Only the
                // worker holding the row lock may touch the path, even during recovery.
                tx.executeWithoutResult(status -> {
                    if (db.queryForList(dialect.select("select id from asset_version where id=? and state='DELETING' for update"),
                            Long.class, id).isEmpty()) return;
                    try {
                        deleteFiles(target);
                    } catch (IOException e) {
                        throw new java.io.UncheckedIOException(e);
                    }
                    db.update("delete from asset_version_file where version_id=?", id);
                    db.update("delete from asset_version where id=? and state='DELETING'", id);
                });
            } catch (RuntimeException failure) {
                log.warn("资源版本 {} 回收失败，下次任务将重试", id, failure);
            }
        }
    }

    private void audit() {
        // Scan by version in small batches. Do not attempt to repair missing files or
        // guess a replacement from a similarly named library entry.
        long cursor = 0;
        while (true) {
            List<Long> ids = db.queryForList(dialect.select("select id from asset_version where state='ACTIVE' and id>? order by id limit 100"),
                    Long.class, cursor);
            if (ids.isEmpty()) break;
            for (long id : ids) {
                cursor = id;
                var entries = db.query("""
                        select v.kind,v.storage_key,v.entry_path,f.relative_path,f.byte_size
                        from asset_version v join asset_version_file f on f.version_id=v.id
                        where v.id=? and v.state='ACTIVE' and exists
                        (select 1 from asset_ref r where r.version_id=v.id)
                        """, (rs, i) -> new AssetVersions.File(id, 0, AssetKind.valueOf(rs.getString(1)), rs.getString(2),
                        rs.getString(3), rs.getString(4), "", rs.getLong(5)), id);
                if (entries.isEmpty()) log.warn("资源版本 {} 缺少文件清单或有效引用，请核对", id);
                for (var entry : entries) {
                    try { entry.checkedPath(); }
                    catch (RuntimeException failure) { log.warn("资源版本 {} 的文件缺失或大小不符 {}", id, entry.member()); }
                }
            }
        }
    }

    private void deleteFiles(Target target) throws IOException {
        // A shared date directory must never become the target of a recursive deletion.
        AssetPath location = AssetPath.parse(target.kind, target.storage);
        if (location.isPackage()) throw new IOException("资源存储路径不合法");
        Path path = target.kind.resolve(target.storage);
        if (!Files.isDirectory(path, LinkOption.NOFOLLOW_LINKS)) {
            Files.deleteIfExists(path);
            return;
        }
        if (target.storage.equals(target.entry) || (target.kind != AssetKind.MODEL && target.kind != AssetKind.COMPONENT))
            throw new IOException("非资源包不能删除目录");
        try (var files = Files.walk(path)) {
            for (Path file : files.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(file);
        }
    }

    private Target claim(long id, long cutoff) {
        var candidates = db.query(dialect.select("""
                select kind,storage_key,entry_path from asset_version where id=? and
                (state='DELETING' or (state='UNUSED' and unreferenced_at<=?)) for update
                """), (rs, i) -> new Target(AssetKind.valueOf(rs.getString(1)), rs.getString(2), rs.getString(3)), id, cutoff);
        if (candidates.isEmpty()) return null;
        if (!db.queryForList(dialect.select("select version_id from asset_ref where version_id=? limit 1 for update"), Long.class, id).isEmpty())
            throw new IllegalStateException("待回收资源仍被引用");
        db.update("update asset_version set state='DELETING' where id=?", id);
        return candidates.get(0);
    }
}
