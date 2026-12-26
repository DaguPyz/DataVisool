/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.global.AppStatusCode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;

@Service
public class ReleaseAssets {
    private final AssetCatalog catalog;
    private final JdbcTemplate db;
    private final DatabaseDialect dialect;
    private final AssetDocument documents;
    private final AssetVersions versions;
    private final AssetTickets tickets;

    public ReleaseAssets(AssetCatalog catalog, JdbcTemplate db, AssetDocument documents,
                         AssetVersions versions, AssetTickets tickets, DatabaseDialect dialect) {
        this.catalog = catalog;
        this.db = db;
        this.dialect = dialect;
        this.documents = documents;
        this.versions = versions;
        this.tickets = tickets;
    }

    public record Scope(long main, long revision, long access, boolean encrypted, long expiresAt, int state) {
        String ticketSubject() { return main + "/" + revision + "/" + access; }

        public void check() {
            if (state != 1) throw new AppException(AppStatusCode.DATA_EXCEPTION, "发布已停用");
            if (expiresAt <= java.time.Instant.now().getEpochSecond())
                throw new AppException(AppStatusCode.DATA_EXCEPTION, "发布已超过有效期");
        }
    }

    public Scope scope(long page) {
        var scopes = db.query("""
                select root.id, a.content_revision, m.access_revision, root.encrypt,
                       root.expiration_date, root.update_time, root.state, p.state
                from asset_release a join asset_release m on m.release_id=a.main_release_id
                    and m.main_release_id=m.release_id and m.content_revision=a.content_revision
                join project_release root on root.id=m.release_id and root.deleted=0
                join project_release p on p.id=a.release_id and p.deleted=0 and p.user_id=root.user_id
                where p.id=?
                """, (rs, n) -> {
            int days = rs.getInt(5);
            long end = days <= 0 ? Long.MAX_VALUE : rs.getObject(6, LocalDateTime.class)
                    .plusDays(days).atZone(ZoneId.systemDefault()).toEpochSecond();
            return new Scope(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getBoolean(4),
                    end, rs.getInt(7) == 1 && rs.getInt(8) == 1 ? 1 : 0);
        }, page);
        if (scopes.isEmpty()) throw new AppException(404, "发布的项目不存在");
        return scopes.get(0);
    }

    public Scope authorized(long page) {
        Scope scope = scope(page);
        scope.check();
        if (!tickets.permitted(scope)) throw new AppException(AppStatusCode.PWD_ERR);
        return scope;
    }

    public void renew(long main, long revision) {
        Scope scope = authorized(main);
        if (main != scope.main || revision != scope.revision) throw changed();
        tickets.grant(scope);
    }

    public String render(String raw, long page, Scope scope) {
        var byPath = versions.referenced("RELEASE", page, scope.revision);
        if (byPath.isEmpty()) return raw;
        String prefix = "/api/release/assets/" + scope.main + "/" + scope.revision + "/" + page + "/";
        return documents.rewrite(raw, true, link -> {
            var file = byPath.get(link.hash());
            if (file == null) throw AssetKind.invalid();
            return prefix + file.id() + "/" + UriUtils.encodePath(file.member(), StandardCharsets.UTF_8);
        });
    }

    public List<Long> pages(long id) {
        return db.queryForList("""
                select a.release_id from asset_release a join asset_release b
                on a.main_release_id=b.main_release_id and a.content_revision=b.content_revision
                where b.release_id=?
                """, Long.class, id);
    }

    public long owner(long project) {
        var ids = db.queryForList(dialect.select("select user_id from project where id=? and deleted=0 for update"), Long.class, project);
        if (ids.isEmpty()) throw new AppException(AppStatusCode.UNAUTHORIZED);
        return ids.get(0);
    }

    public long next(long main, Long expected) {
        var values = db.queryForList(dialect.select("""
                select content_revision from asset_release where release_id=? and main_release_id=? for update
                """), Long.class, main, main);
        if (values.isEmpty() || (expected != null && !expected.equals(values.get(0)))) throw changed();
        return values.get(0) + 1;
    }

    public void invalidate(long main) {
        if (db.update("""
                update asset_release set access_revision=access_revision+1
                where main_release_id=? and release_id=?
                """, main, main) != 1) throw changed();
    }

    private static AppException changed() {
        return new AppException(409, "发布内容已更新，请重新加载");
    }

    @Transactional
    public void record(long main, long page, long revision, long project, long owner, String data, boolean migration) {
        if (db.update("""
                update asset_release set content_revision=?,access_revision=access_revision+1
                where main_release_id=? and release_id=?
                """, revision, main, page) == 0) {
            db.update("""
                    insert into asset_release(release_id,main_release_id,content_revision,access_revision)
                    values(?,?,?,1)
                    """, page, main, revision);
        }
        boolean contextual = catalog.publish(page, revision, project, owner, data, migration);
        if (!migration && contextual) {
            String canonical = documents.rewrite(data, true, link ->
                    link.kind().prefix() + UriUtils.encodePath(link.path(), StandardCharsets.UTF_8));
            db.update("update project_release set data_json=? where id=?", canonical, page);
        }
    }

    public void remove(Collection<Long> pages) {
        for (long page : new TreeSet<>(pages)) {
            db.update("delete from asset_release where release_id=?", page);
            catalog.removePage(page);
        }
    }
}
