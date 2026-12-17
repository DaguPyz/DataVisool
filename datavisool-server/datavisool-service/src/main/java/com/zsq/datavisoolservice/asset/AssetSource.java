/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.migration.SystemDatabase;

/** The only tables permitted to register asset owners. No request parameter becomes a table name. */
public enum AssetSource {
    IMAGE("image", AssetKind.IMAGE),
    VIDEO("video", AssetKind.VIDEO),
    MODEL("three_d_model", AssetKind.MODEL),
    FONT("font", AssetKind.FONT),
    COMPONENT("remote_component", AssetKind.COMPONENT),
    SCRIPT("dynamic_script", AssetKind.SCRIPT),
    AVATAR("user", AssetKind.AVATAR, "avatar", null),
    DOCUMENT("remote_component_document", AssetKind.COMPONENT, "package_url", null),
    PROJECT("project", AssetKind.COVER, "cover", "data_json"),
    TEMPLATE("template", AssetKind.TEMPLATE_COVER, "cover_url", "template_json");

    final String table;
    final AssetKind kind;
    final String path;
    final String body;

    AssetSource(String table, AssetKind kind) {
        this(table, kind, "url", null);
    }

    AssetSource(String table, AssetKind kind, String path, String body) {
        this.table = table;
        this.kind = kind;
        this.path = path;
        this.body = body;
    }

    public String table(SystemDatabase dialect) {
        if (this == AVATAR) return dialect == SystemDatabase.POSTGRESQL ? "\"user\"" : "`user`";
        return table;
    }

    String query(SystemDatabase dialect) {
        String owner = this == AVATAR ? "id" : "user_id";
        String file = this == SCRIPT ? "case when type='LOCAL' then url else null end" : path;
        return "select " + owner + ",deleted," + file + "," + (body == null ? "null" : body)
                + " from " + table(dialect) + " where id=? for update";
    }
}
