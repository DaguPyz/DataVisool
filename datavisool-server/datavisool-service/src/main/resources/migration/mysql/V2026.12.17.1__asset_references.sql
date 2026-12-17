-- Licensed under the DataVisool License. See the LICENSE file distributed with this software.
-- Never update project_release when backfilling. Its update_time anchors expiration.
create table asset_version (
    id bigint primary key,
    owner_user_id bigint not null,
    kind varchar(24) not null,
    storage_key varchar(1024) not null,
    storage_hash char(64) not null unique,
    entry_path varchar(1024) not null,
    state varchar(16) not null,
    unreferenced_at bigint
);
create index idx_asset_gc on asset_version(state, unreferenced_at);

create table asset_version_file (
    version_id bigint not null,
    relative_path varchar(1024) not null,
    path_hash char(64) not null unique,
    media_type varchar(128) not null,
    byte_size bigint not null,
    primary key(version_id, path_hash),
    foreign key(version_id) references asset_version(id)
);

create table asset_ref (
    holder_type varchar(32) not null,
    holder_id bigint not null,
    revision bigint not null,
    purpose varchar(32) not null,
    version_id bigint not null,
    primary key(holder_type, holder_id, revision, purpose, version_id),
    foreign key(version_id) references asset_version(id)
);
create index idx_asset_ref_version on asset_ref(version_id, holder_type, holder_id);

create table asset_release (
    release_id bigint primary key,
    main_release_id bigint not null,
    content_revision bigint not null,
    access_revision bigint not null
);
create index idx_asset_release_main on asset_release(main_release_id, content_revision);

create table asset_migration (
    stage varchar(32) primary key,
    last_id bigint not null,
    finished smallint not null default 0
);
