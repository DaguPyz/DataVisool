/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import org.springframework.http.MediaTypeFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.*;
import java.util.*;

/** Only calls from a trusted business row may register physical files. */
@Repository
public class AssetVersions {
    private static final Set<String> MODEL = Set.of("gltf","glb","obj","fbx","mtl","bin","json","txt",
            "png","jpg","jpeg","bmp","gif","webp","ktx","ktx2","basis","tga","dds","hdr","exr");
    private static final Set<String> COMPONENT = Set.of("js","mjs","css","wasm","png","jpg","jpeg","bmp",
            "gif","webp","avif","svg","woff2","woff","ttf","otf","eot","ico","mp4","webm","bin","json");
    private final JdbcTemplate db;

    public AssetVersions(JdbcTemplate db) {
        this.db = db;
    }

    public record File(long id, long owner, AssetKind kind, String storage, String entry,
                       String member, String mediaType, long size) {
        public String relative() {
            return storage.equals(entry) ? member : storage + "/" + member;
        }
        public String hash() { return kind.hashPath(relative()); }
        public Path checkedPath() {
            Path path = kind.resolve(relative());
            try {
                if (!Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS) || Files.size(path) != size)
                    throw AssetKind.invalid();
                return path;
            } catch (IOException e) {
                throw AssetKind.invalid();
            }
        }
    }

    private static final String SELECT = """
            select v.id, v.owner_user_id, v.kind, v.storage_key, v.entry_path,
                   f.relative_path, f.media_type, f.byte_size
              from asset_version v join asset_version_file f on v.id=f.version_id
            """;

    private static final org.springframework.jdbc.core.RowMapper<File> ROW = (r, n) ->
            new File(r.getLong(1), r.getLong(2), AssetKind.valueOf(r.getString(3)),
                    r.getString(4), r.getString(5), r.getString(6), r.getString(7), r.getLong(8));

    public File find(String hash) {
        return db.query(SELECT + " where f.path_hash=? and v.state in ('ACTIVE','UNUSED')", ROW, hash)
                .stream().findFirst().orElse(null);
    }

    public Map<String,File> referenced(String holder, long id, long revision) {
        Map<String,File> files = new HashMap<>();
        db.query(SELECT + """
                 join asset_ref a on a.version_id=v.id
                 where a.holder_type=? and a.holder_id=? and a.revision=? and v.state='ACTIVE'
                """, ROW, holder, id, revision).forEach(file -> files.put(file.hash(), file));
        return files;
    }

    public File member(String holder, long page, long revision, long version, String relative) {
        return db.query(SELECT + """
                 join asset_ref a on a.version_id=v.id
                 where a.holder_type=? and a.holder_id=? and a.revision=? and v.id=?
                   and f.relative_path=? and v.state='ACTIVE'
                """, ROW, holder, page, revision, version, relative).stream()
                .filter(file -> relative.equals(file.member())).findFirst().orElse(null);
    }

    public long register(AssetKind kind, long owner, String stored) {
        String path = kind.stored(stored);
        AssetPath location = AssetPath.parse(kind, path);
        String storage = location.storage();
        File existing = find(kind.hashPath(path));
        if (existing != null) {
            if (existing.owner != owner || !existing.relative().equals(path)) throw AssetKind.invalid();
            existing.checkedPath();
            return existing.id;
        }
        long id = IdWorker.getId();
        String entry = location.isPackage() ? location.entry() : path;
        Path base = kind.resolve(storage);
        if (!Files.isRegularFile(kind.resolve(path), LinkOption.NOFOLLOW_LINKS)) throw AssetKind.invalid();
        db.update("""
                insert into asset_version(id,owner_user_id,kind,storage_key,storage_hash,entry_path,state)
                values(?,?,?,?,?,?,'ACTIVE')
                """, id, owner, kind.name(), storage, kind.hashPath(storage), entry);
        if (!location.isPackage()) {
            registerFile(kind, id, entry, entry);
        } else {
            try (var walk = Files.walk(base)) {
                walk.filter(p -> Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS)).forEach(p -> {
                    String member = base.relativize(p).toString().replace('\\','/');
                    if (runtimeMember(kind, member)) registerFile(kind, id, storage + "/" + member, member);
                });
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
            if (find(kind.hashPath(path)) == null) throw AssetKind.invalid();
        }
        return id;
    }

    static boolean runtimeMember(AssetKind kind, String member) {
        String lower = member.toLowerCase(Locale.ROOT);
        if (lower.startsWith(".") || lower.contains("/.") || lower.startsWith("__macosx/")) return false;
        String extension = lower.substring(lower.lastIndexOf('.') + 1);
        if (kind == AssetKind.MODEL) return MODEL.contains(extension);
        if (kind != AssetKind.COMPONENT || !COMPONENT.contains(extension)) return false;
        return !lower.equals("manifest.json") && !lower.endsWith("/manifest.json")
                && !lower.matches("(^|.*/)(common|docs?|documents?|src)/.*");
    }

    private void registerFile(AssetKind kind, long id, String path, String member) {
        String type = switch (member.substring(member.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "js", "mjs" -> "text/javascript";
            case "gltf" -> "model/gltf+json";
            case "glb" -> "model/gltf-binary";
            case "wasm" -> "application/wasm";
            default -> MediaTypeFactory.getMediaType(member).map(Object::toString).orElse("application/octet-stream");
        };
        try {
            db.update("""
                    insert into asset_version_file(version_id,relative_path,path_hash,media_type,byte_size)
                    values(?,?,?,?,?)
                    """, id, member, kind.hashPath(path), type, Files.size(kind.resolve(path)));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
