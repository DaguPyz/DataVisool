/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import com.zsq.datavisoolservice.global.AppException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.util.UriUtils;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;

/** Business data and its reference set are written in the caller's transaction. */
@Service
@Transactional(propagation = Propagation.MANDATORY)
public class AssetCatalog {
    private final JdbcTemplate db;
    private final DatabaseDialect dialect;
    private final AssetVersions versions;
    private final AssetDocument documents;

    public AssetCatalog(JdbcTemplate db, DatabaseDialect dialect, AssetVersions versions, AssetDocument documents) {
        this.db = db;
        this.dialect = dialect;
        this.versions = versions;
        this.documents = documents;
    }

    private record SourceRow(Long owner, boolean deleted, String path, String data) {}
    private record Ref(long version, String purpose, Long template) {
        Ref(long version, String purpose) { this(version, purpose, null); }
    }

    private static String managed(AssetSource source, long id, AssetVersions.File file) {
        return "/static/managed/" + source + "/" + id + "/" + file.id() + "/"
                + UriUtils.encodePath(file.member(), StandardCharsets.UTF_8);
    }

    @Transactional(readOnly = true)
    public String displayFile(AssetSource source, long id) {
        return versions.referenced(source.name(), id, 0).values().stream()
                .filter(file -> file.kind() == source.kind).findFirst().map(file -> managed(source, id, file)).orElse(null);
    }

    @Transactional(readOnly = true)
    public String displayContent(AssetSource source, long id, String raw) {
        var files = versions.referenced(source.name(), id, 0);
        if (files.isEmpty()) return raw;
        return documents.rewrite(raw, false, link -> {
            var file = files.get(link.hash());
            if (file == null) throw unavailable(id, link);
            return managed(source, id, file);
        });
    }

    @Transactional(readOnly = true)
    public boolean retained(long owner, Collection<String> projects, AssetKind kind, String key) {
        var file = versions.find(kind.hashPath(key));
        if (file == null || file.owner() != owner || !file.relative().equals(key)) return false;
        for (String project : projects) {
            if (project == null || !project.matches("[0-9]{1,19}")) continue;
            if (!db.queryForList("""
                    select version_id from asset_ref where holder_type='PROJECT' and holder_id=?
                    and version_id=? and purpose='CONTENT'
                    """, Long.class, Long.parseLong(project), file.id()).isEmpty()) {
                file.checkedPath();
                return true;
            }
        }
        return false;
    }

    public record UserRelease(String id, String name, boolean enabled) {}

    @Transactional(readOnly = true)
    public List<UserRelease> userReleases(List<Long> users) {
        if (users == null || users.isEmpty()) return List.of();
        String values = String.join(",", Collections.nCopies(users.size(), "?"));
        return db.query("""
                select r.id,r.name,r.state from project_release r join asset_release a
                on a.release_id=r.id and a.main_release_id=r.id
                where r.deleted=0 and r.user_id in (""" + values + ") order by r.id",
                (r, n) -> new UserRelease(r.getString(1), r.getString(2), r.getInt(3) == 1), users.toArray());
    }

    public void disableReleases(List<Long> users) {
        for (var release : userReleases(users)) {
            long id = Long.parseLong(release.id());
            db.update("update project_release set state=0 where id=? and deleted=0", id);
            db.update("update asset_release set access_revision=access_revision+1 where release_id=?", id);
        }
    }

    public void sync(AssetSource source, long id) {
        sync(source, id, false, null);
    }

    public void detachDeleted(AssetSource source, Collection<Long> ids) {
        // Batch requests may also include rows the caller could not delete.
        for (long id : new TreeSet<>(ids)) {
            if (db.queryForList(dialect.select("select id from " + source.table(dialect)
                    + " where id=? and deleted=1 for update"), Long.class, id).isEmpty()) continue;
            if (source == AssetSource.COMPONENT) syncComponent(id);
            else sync(source, id);
        }
    }

    private void sync(AssetSource source, Collection<Long> ids) {
        for (Long id : new TreeSet<>(ids)) sync(source, id);
    }

    public void copyProject(long sourceId, long targetId) {
        sync(AssetSource.PROJECT, targetId, false, sourceId);
    }

    public void backfill(AssetSource source, long id) {
        sync(source, id, true, null);
    }

    private void sync(AssetSource source, long id, boolean migration, Long copiedFrom) {
        List<SourceRow> rows = db.query(source.query(dialect), (rs, n) ->
                new SourceRow(rs.getObject(1, Long.class), rs.getInt(2) != 0, rs.getString(3), rs.getString(4)), id);
        if (rows.isEmpty()) return;
        SourceRow row = rows.get(0);
        Set<Ref> refs = new HashSet<>();
        if (row.path != null && !row.path.isBlank() && (!row.deleted || migration)) {
            if (row.owner == null || row.owner <= 0) {
                if (!row.deleted) throw AssetKind.invalid();
            } else if (!row.deleted || Files.isRegularFile(source.kind.resolve(source.kind.stored(row.path)))) {
                long version = versions.register(source.kind, row.owner, row.path);
                if (!row.deleted) refs.add(new Ref(version, source.kind.name()));
                else markUnused(version);
            }
        }
        boolean contextual = false;
        if (!row.deleted && source.body != null) {
            for (var link : documents.inspect(row.data, false).files()) {
                var file = ownedFile(link, row.owner, id);
                contextual |= link.managed();
                refs.add(new Ref(file.id(), "CONTENT", link.template()));
            }
        }
        replace(source.name(), id, 0, refs, migration ? null : source.name(), id, copiedFrom);
        if (!migration && contextual) {
            // The UI may have loaded a template or an administrator's managed view. The
            // saved project owns its own references and never depends on the source URL.
            String canonical = documents.rewrite(row.data, false, link ->
                    link.kind().prefix() + UriUtils.encodePath(link.path(), StandardCharsets.UTF_8));
            if (!row.data.equals(canonical)) db.update("update " + source.table(dialect)
                    + " set " + source.body + "=? where id=?", canonical, id);
        }
    }

    public void syncComponent(long id) {
        sync(AssetSource.COMPONENT, id);
        sync(AssetSource.DOCUMENT, db.queryForList(
                "select id from remote_component_document where remote_component_id=? order by id", Long.class, id));
    }

    public boolean publish(long pageId, long revision, long projectId, long owner, String raw, boolean migration) {
        Set<Ref> refs = new HashSet<>();
        boolean contextual = false;
        for (var link : documents.inspect(raw, true).files()) {
            contextual |= link.managed();
            var file = ownedFile(link, owner, pageId);
            if (link.kind() == AssetKind.SCRIPT) documents.checkPublishedScript(file, projectId);
            refs.add(new Ref(file.id(), link.kind().name(), link.template()));
        }
        replace("RELEASE", pageId, revision, refs, migration ? null : "PROJECT", projectId, null);
        return contextual;
    }

    public void removePage(long pageId) {
        replace("RELEASE", pageId, 0, Set.of(), null, 0, null);
    }

    private AssetVersions.File ownedFile(AssetDocument.Link link, Long owner, long id) {
        var file = versions.find(link.hash());
        if (file == null || !Objects.equals(owner, file.owner())) throw unavailable(id, link);
        file.checkedPath();
        return file;
    }

    private static AppException unavailable(long id, AssetDocument.Link link) {
        return new AppException(400, "页面 " + id + " 的资源不可用，请重新选择：" + link.field());
    }

    private boolean hasSource(long version, String type, long id, Long copiedFrom) {
        return !db.queryForList(dialect.select("""
                select version_id from asset_ref where version_id=? and
                (holder_type in ('IMAGE','FONT','COMPONENT','VIDEO','MODEL','SCRIPT')
                 or (holder_type=? and holder_id in (?,?))) limit 1 for update
                """), Long.class, version, type, id, copiedFrom == null ? id : copiedFrom).isEmpty();
    }

    /** Lock both old and new versions in a deterministic order. GC takes the same row lock. */
    private void replace(String holder, long id, long revision, Set<Ref> refs,
                         String source, long sourceId, Long copiedFrom) {
        TreeSet<Long> affected = new TreeSet<>(db.queryForList(
                dialect.select("select version_id from asset_ref where holder_type=? and holder_id=? for update"), Long.class, holder, id));
        for (Ref ref : refs) affected.add(ref.version);
        if (affected.isEmpty()) return;
        for (long version : affected) {
            String state = db.queryForObject(dialect.select("select state from asset_version where id=? for update"), String.class, version);
            if (!"ACTIVE".equals(state) && !"UNUSED".equals(state)) throw AssetKind.invalid();
        }
        if (source != null) {
            for (Ref ref : refs) {
                if (("RELEASE".equals(holder) || "CONTENT".equals(ref.purpose))
                        && !hasSource(ref.version, source, sourceId, copiedFrom)
                        && (ref.template == null || !hasSource(ref.version, "TEMPLATE", ref.template, null)))
                    throw new AppException(400, "页面 " + sourceId + " 的资源已移除，请重新选择");
            }
        }
        db.update("delete from asset_ref where holder_type=? and holder_id=?", holder, id);
        Set<String> inserted = new HashSet<>();
        for (Ref ref : refs) {
            if (!inserted.add(ref.purpose + "/" + ref.version)) continue;
            db.update("insert into asset_ref(holder_type,holder_id,revision,purpose,version_id) values(?,?,?,?,?)",
                    holder, id, revision, ref.purpose, ref.version);
            db.update("update asset_version set state='ACTIVE', unreferenced_at=null where id=? and state='UNUSED'", ref.version);
            affected.remove(ref.version);
        }
        for (long version : affected) markUnused(version);
    }

    private void markUnused(long version) {
        db.queryForObject(dialect.select("select id from asset_version where id=? for update"), Long.class, version);
        if (db.queryForList(dialect.select("select version_id from asset_ref where version_id=? limit 1 for update"), Long.class, version).isEmpty())
            db.update("update asset_version set state='UNUSED',unreferenced_at=? where id=? and state='ACTIVE'",
                    System.currentTimeMillis(), version);
    }
}
