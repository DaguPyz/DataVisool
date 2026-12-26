/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import com.zsq.datavisoolservice.global.AppException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.context.annotation.DependsOn;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;
import java.util.function.LongConsumer;

/** Startup barrier: Spring has not opened the HTTP port or started scheduled cleanup yet. */
@Component
@DependsOn({"databaseMigrationAware", "appBaseConfig"})
public class AssetMigration implements SmartInitializingSingleton {
    private static final Logger log = LoggerFactory.getLogger(AssetMigration.class);
    private final AssetCatalog catalog;
    private final ReleaseAssets releases;
    private final AssetDocument documents;
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final DatabaseDialect dialect;

    public AssetMigration(AssetCatalog catalog, ReleaseAssets releases, AssetDocument documents,
                          JdbcTemplate db, TransactionTemplate tx, DatabaseDialect dialect) {
        this.catalog = catalog;
        this.releases = releases;
        this.documents = documents;
        this.db = db;
        this.tx = tx;
        this.dialect = dialect;
    }

    @Override
    public void afterSingletonsInstantiated() {
        if (done("READY")) return;
        for (AssetSource source : AssetSource.values()) {
            stage(source.name(), source.table(dialect), id -> catalog.backfill(source, id));
        }
        stage("RELEASE", "project_release", this::release);
        var orphans = db.queryForList(dialect.select("""
                select p.id from project_release p where p.deleted=0 and p.group_id is not null
                and not exists (select 1 from project_release m where m.group_id=p.group_id
                and m.group_main=1 and m.deleted=0 and m.user_id=p.user_id) limit 10
                """), Long.class);
        if (!orphans.isEmpty()) throw new IllegalStateException("找不到主发布，停止资源迁移：" + orphans);
        db.update("insert into asset_migration(stage,last_id,finished) values('READY',0,1)");
        log.info("静态资源引用迁移完成");
    }

    private boolean done(String stage) {
        return !db.queryForList("select stage from asset_migration where stage=? and finished=1", String.class, stage).isEmpty();
    }

    private void stage(String stage, String table, LongConsumer action) {
        if (done(stage)) return;
        if (db.queryForList("select stage from asset_migration where stage=?", String.class, stage).isEmpty())
            db.update("insert into asset_migration(stage,last_id) values(?,?)", stage, Long.MIN_VALUE);
        while (Boolean.TRUE.equals(tx.execute(status -> {
            long cursor = Objects.requireNonNull(db.queryForObject(
                    dialect.select("select last_id from asset_migration where stage=? for update"), Long.class, stage));
            var ids = db.queryForList(dialect.select("select id from " + table + " where id>? order by id limit 100"), Long.class, cursor);
            if (ids.isEmpty()) {
                db.update("update asset_migration set finished=1 where stage=?", stage);
                return false;
            }
            for (long id : ids) {
                try {
                    action.accept(id);
                } catch (RuntimeException error) {
                    String detail = error instanceof AppException e ? e.getMsg() : error.getMessage();
                    throw new IllegalStateException("静态资源迁移中止，请核对 " + stage + " 记录 " + id + "：" + detail, error);
                }
            }
            db.update("update asset_migration set last_id=? where stage=?", ids.get(ids.size() - 1), stage);
            return true;
        }))) {
            log.debug("已提交一批 {} 资源引用", stage);
        }
    }

    private record Page(long id, long owner, Long group, boolean main, long project, String data) {}

    private Page load(long id) {
        var rows = db.query(dialect.select("""
                select id,user_id,group_id,group_main,project_id,data_json
                from project_release where id=? and deleted=0 for update
                """), (r, n) -> new Page(r.getLong(1),r.getLong(2),r.getObject(3,Long.class),
                r.getInt(4)==1,r.getLong(5),r.getString(6)), id);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private void release(long id) {
        Page root = load(id);
        if (root == null || root.group != null && !root.main) return;
        if (root.owner <= 0) throw AssetKind.invalid();
        Set<Long> visited = new HashSet<>();
        visit(root, root, visited, new HashSet<>());
        if (root.group != null) {
            // Old overwrite releases can retain mappings for removed screens. Never revive them.
            var inactive = db.queryForList("""
                    select id from project_release where group_id=? and deleted=0
                    """, Long.class, root.group);
            inactive.removeAll(visited);
            if (!inactive.isEmpty()) log.warn("发布 {} 不再引用以下页面，未授予访问权限 {}", id, inactive);
        }
    }

    private void visit(Page root, Page page, Set<Long> visited, Set<Long> stack) {
        if (visited.contains(page.id)) return;
        if (!stack.add(page.id)) throw new IllegalStateException("循环引用 " + page.id);
        if (page.data == null || page.data.isBlank()) throw AssetKind.invalid();
        for (long childId : documents.inspect(page.data, true).screens()) {
            Page child = load(childId);
            if (child == null || child.main || root.group == null || !root.group.equals(child.group) || root.owner != child.owner)
                throw new IllegalStateException("引用大屏不在原发布组内 " + childId);
            visit(root, child, visited, stack);
        }
        releases.record(root.id, page.id, 1, page.project, page.owner, page.data, true);
        stack.remove(page.id);
        visited.add(page.id);
    }
}
