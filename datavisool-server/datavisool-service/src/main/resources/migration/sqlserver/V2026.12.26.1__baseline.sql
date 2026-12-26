-- Licensed under the DataVisool License. See the LICENSE file distributed with this software.
-- SQL Server 2019 / 2022, default schema dbo. Run via MyBatis ScriptRunner.
set ansi_nulls on;
set quoted_identifier on;
set xact_abort on;

create table ai_agent_attachment (
    attachment_id nvarchar(64) not null,
    thread_id nvarchar(64) not null,
    turn_id nvarchar(64),
    content_json nvarchar(max) not null,
    created_at bigint not null,
    primary key (attachment_id)
);
create index idx_ai_agent_attachment_turn on ai_agent_attachment (thread_id, turn_id);

create table ai_agent_checkpoint (
    checkpoint_id nvarchar(64) not null,
    run_id nvarchar(64) not null,
    state_json nvarchar(max) not null,
    revision bigint not null default 0,
    status nvarchar(32) not null default 'active',
    created_at bigint not null,
    primary key (checkpoint_id)
);
create index idx_ai_agent_checkpoint_run on ai_agent_checkpoint (run_id, revision);

create table ai_agent_event (
    event_id nvarchar(64) not null,
    thread_id nvarchar(64) not null,
    turn_id nvarchar(64),
    run_id nvarchar(64),
    sequence_no bigint not null,
    event_type nvarchar(128) not null,
    payload_json nvarchar(max) not null,
    created_at bigint not null,
    primary key (event_id),
    constraint uk_ai_agent_event_sequence unique (thread_id, sequence_no)
);
create index idx_ai_agent_event_thread on ai_agent_event (thread_id, sequence_no);
create index idx_ai_agent_event_run on ai_agent_event (run_id, sequence_no);

create table ai_agent_item (
    item_id nvarchar(64) not null,
    thread_id nvarchar(64) not null,
    turn_id nvarchar(64) not null,
    item_type nvarchar(64) not null,
    content_json nvarchar(max) not null,
    sequence_no bigint not null,
    created_at bigint not null,
    primary key (item_id),
    constraint uk_ai_agent_item_sequence unique (turn_id, sequence_no)
);
create index idx_ai_agent_item_thread on ai_agent_item (thread_id, created_at);
create index idx_ai_agent_item_turn on ai_agent_item (turn_id, sequence_no);

create table ai_agent_operation (
    operation_id nvarchar(128) not null,
    project_id nvarchar(64) not null,
    thread_id nvarchar(64) not null,
    turn_id nvarchar(64) not null,
    run_id nvarchar(64) not null,
    operation_type nvarchar(128) not null,
    status nvarchar(32) not null,
    request_json nvarchar(max) not null,
    result_json nvarchar(max),
    base_revision nvarchar(128),
    result_revision nvarchar(128),
    created_at bigint not null,
    updated_at bigint not null,
    primary key (operation_id)
);
create index idx_ai_agent_operation_scope on ai_agent_operation (project_id, thread_id, turn_id);
create index idx_ai_agent_operation_run on ai_agent_operation (run_id, created_at);

create table ai_agent_pending_input (
    input_id nvarchar(64) not null,
    thread_id nvarchar(64) not null,
    turn_id nvarchar(64) not null,
    run_id nvarchar(64) not null,
    prompt_json nvarchar(max) not null,
    status nvarchar(32) not null default 'pending',
    answer_json nvarchar(max),
    created_at bigint not null,
    updated_at bigint not null,
    primary key (input_id)
);
create index idx_ai_agent_pending_input_turn on ai_agent_pending_input (turn_id, status, created_at);

create table ai_agent_run (
    run_id nvarchar(64) not null,
    turn_id nvarchar(64) not null,
    status nvarchar(32) not null default 'queued',
    cancel_requested integer not null default 0,
    consumed_steer_version integer not null default 0,
    worker_id nvarchar(64),
    lease_expires_at bigint,
    checkpoint_id nvarchar(64),
    created_at bigint not null,
    started_at bigint,
    ended_at bigint,
    limits_json nvarchar(max),
    usage_json nvarchar(max),
    primary key (run_id)
);
create index idx_ai_agent_run_turn on ai_agent_run (turn_id);
create index idx_ai_agent_run_status on ai_agent_run (status, created_at);
create index idx_ai_agent_run_lease on ai_agent_run (status, lease_expires_at);

create table ai_agent_thread (
    thread_id nvarchar(64) not null,
    project_id nvarchar(64) not null,
    user_id nvarchar(64) not null,
    title nvarchar(255),
    status nvarchar(32) not null default 'active',
    current_turn_id nvarchar(64),
    event_sequence_no bigint not null default 0,
    created_at bigint not null,
    updated_at bigint not null,
    primary key (thread_id),
    constraint uk_ai_agent_thread_scope unique (thread_id, user_id, project_id)
);
create index idx_ai_agent_thread_project on ai_agent_thread (user_id, project_id, status, updated_at);

create table ai_agent_turn (
    turn_id nvarchar(64) not null,
    thread_id nvarchar(64) not null,
    request_id nvarchar(64),
    input_text nvarchar(max) not null,
    input_attachments nvarchar(max),
    context_json nvarchar(max),
    status nvarchar(32) not null default 'queued',
    steer_version integer not null default 0,
    created_at bigint not null,
    started_at bigint,
    ended_at bigint,
    primary key (turn_id)
);
create unique index uk_ai_agent_turn_request on ai_agent_turn(thread_id, request_id) where request_id is not null;
create index idx_ai_agent_turn_thread on ai_agent_turn (thread_id, created_at);
create index idx_ai_agent_turn_status on ai_agent_turn (status, created_at);

create table ai_model (
    id bigint identity(1,1),
    name nvarchar(255) not null,
    provider nvarchar(128) not null,
    variants_json nvarchar(max),
    default_variant nvarchar(255),
    config_revision bigint not null default 0,
    base_url nvarchar(512),
    api_key nvarchar(max),
    description nvarchar(max),
    temperature float(53) not null default 0.7,
    max_tokens bigint,
    enabled integer not null default 1,
    is_default integer not null default 0,
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    user_id bigint,
    primary key (id)
);
create index idx_ai_model_deleted_update_time on ai_model (deleted, is_default, enabled, update_time);
create index idx_ai_model_user_deleted_update_time on ai_model (user_id, deleted, is_default, enabled, update_time);

create unique index uk_ai_model_default_owner on ai_model(user_id)
    where deleted = 0 and is_default = 1 and user_id is not null;

create table ai_agent_memory (
    scope_key nvarchar(128) primary key,
    content nvarchar(max) not null
);

create table app_plugin_installation (
    plugin_id nvarchar(128) COLLATE Latin1_General_100_BIN2 not null,
    plugin_version nvarchar(64) not null,
    manifest_json nvarchar(max) not null check (ISJSON(manifest_json) = 1),
    storage_key nvarchar(512) not null,
    enabled smallint not null default 1,
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    primary key (plugin_id)
);

create table auth_permission (
    id integer identity(1,1),
    name nvarchar(50) not null,
    description nvarchar(255),
    deleted integer not null default 0,
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    primary key (id)
);

create table auth_revoked_token (
    token_hash char(64) not null,
    expires_at bigint not null,
    primary key (token_hash)
);
create index idx_auth_revoked_token_expires_at on auth_revoked_token (expires_at);

create table auth_role (
    id integer identity(1,1),
    name nvarchar(50) not null,
    description nvarchar(255),
    deleted integer not null default 0,
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    primary key (id)
);

create table auth_role_permission (
    id integer identity(1,1),
    role_id integer not null,
    permission_id integer not null,
    deleted integer not null default 0,
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    primary key (id),
    constraint idx_role_permission unique (role_id, permission_id)
);

create table auth_user_role (
    id integer identity(1,1),
    user_id integer not null,
    role_id integer not null,
    deleted integer not null default 0,
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    primary key (id),
    constraint idx_user_role unique (user_id, role_id)
);

create table common_api (
    id bigint identity(1,1),
    name nvarchar(255),
    url nvarchar(max) not null,
    method nvarchar(10) not null,
    params nvarchar(max),
    headers nvarchar(max),
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    user_id bigint,
    primary key (id)
);

create table common_database (
    id bigint identity(1,1),
    name nvarchar(255),
    type nvarchar(100) not null,
    ip nvarchar(225) not null,
    port nvarchar(20) not null,
    database_name nvarchar(225) not null,
    username nvarchar(255) not null,
    password nvarchar(255) not null,
    url nvarchar(255),
    allow_sql_script bit not null default 0,
    des nvarchar(500),
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    user_id bigint,
    primary key (id)
);

create table dynamic_script (
    id bigint identity(1,1),
    name nvarchar(255),
    url nvarchar(255) not null,
    type nvarchar(255) not null,
    project_id bigint,
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    user_id bigint,
    primary key (id)
);

create table font (
    id bigint identity(1,1),
    name nvarchar(255),
    url nvarchar(255) not null,
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    user_id bigint,
    primary key (id)
);

create table image (
    id bigint identity(1,1),
    url nvarchar(255) not null,
    name nvarchar(255),
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    deleted integer not null default 0,
    hash nvarchar(255),
    user_id bigint,
    primary key (id)
);

create table local_auth (
    id bigint identity(1,1),
    password nvarchar(255) not null,
    user_id bigint not null,
    deleted integer not null default 0,
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    primary key (id)
);

-- ProjectPO assigns the project ID before insert.
create table project (
    id bigint not null,
    name nvarchar(255) not null,
    des nvarchar(255),
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    deleted integer not null default 0,
    data_json nvarchar(max),
    cover nvarchar(255),
    user_id bigint not null,
    pid bigint,
    primary key (id)
);

create table project_ai_memory (
    project_id bigint not null,
    summary nvarchar(max) not null,
    style_tone nvarchar(max) not null,
    layout_tone nvarchar(max) not null,
    color_system nvarchar(max) not null,
    components nvarchar(max) not null,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    primary key (project_id)
);

-- Release IDs are allocated before references between pages are rewritten.
create table project_release (
    id bigint not null,
    name nvarchar(255),
    state integer not null default 1,
    encrypt bit not null default 0,
    password nvarchar(255),
    data_json nvarchar(max),
    project_id bigint not null,
    expiration_date integer,
    user_id bigint not null,
    group_id bigint,
    group_main smallint,
    project_map nvarchar(max),
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    primary key (id)
);
create index idx_project_release_group_main on project_release (group_id, group_main, deleted);

create table project_release_runtime_common_api (
    id bigint identity(1,1),
    release_id bigint not null,
    common_api_id bigint not null,
    name nvarchar(255),
    url nvarchar(max),
    method nvarchar(32),
    params nvarchar(max),
    headers nvarchar(max),
    source_path nvarchar(1024),
    create_time datetime2(3) not null default sysdatetime(),
    primary key (id),
    constraint uk_release_runtime_common_api unique (release_id, common_api_id)
);
create index idx_release_runtime_common_api_release on project_release_runtime_common_api (release_id);
create index idx_release_runtime_common_api_common_api on project_release_runtime_common_api (common_api_id);

create table project_release_runtime_datasource (
    id bigint identity(1,1),
    release_id bigint not null,
    runtime_data_source_id nvarchar(128) not null,
    target_db bigint not null,
    sql_template nvarchar(max) not null,
    variable_keys nvarchar(max),
    source_path nvarchar(1024),
    create_time datetime2(3) not null default sysdatetime(),
    primary key (id),
    constraint uk_release_runtime_datasource unique (release_id, runtime_data_source_id)
);
create index idx_release_runtime_datasource_release on project_release_runtime_datasource (release_id);
create index idx_release_runtime_datasource_runtime_id on project_release_runtime_datasource (runtime_data_source_id);
create index idx_release_runtime_datasource_target_db on project_release_runtime_datasource (target_db);

create table remote_component (
    id bigint identity(1,1),
    component_name nvarchar(255),
    url nvarchar(255) not null,
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    user_id bigint,
    primary key (id)
);

create table remote_component_document (
    id bigint identity(1,1),
    remote_component_id bigint not null,
    user_id bigint not null,
    component_type nvarchar(128) not null,
    component_version nvarchar(64) not null,
    package_url nvarchar(1024) not null,
    index_json nvarchar(max) not null,
    deleted integer not null default 0,
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    primary key (id)
);
create index idx_component_document_owner on remote_component_document (user_id, remote_component_id, component_version);
create index idx_component_document_package on remote_component_document (remote_component_id, deleted);

create table system_config (
    id bigint identity(1,1),
    name nvarchar(255) not null,
    value nvarchar(max) not null,
    des nvarchar(255),
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    primary key (id)
);

create table template (
    id bigint identity(1,1),
    name nvarchar(255),
    description nvarchar(225),
    template_json nvarchar(max),
    cover_url nvarchar(255),
    user_id bigint not null,
    deleted integer not null default 0,
    update_time datetime2(3) not null default sysdatetime(),
    create_time datetime2(3) not null default sysdatetime(),
    primary key (id)
);

create table three_d_model (
    id bigint identity(1,1),
    name nvarchar(255) not null,
    url nvarchar(500) not null,
    size bigint,
    type nvarchar(100),
    user_id bigint not null,
    is_compressed smallint default 0,
    create_time datetime2(3) default sysdatetime(),
    update_time datetime2(3) default sysdatetime(),
    deleted smallint default 0,
    primary key (id)
);
create index idx_three_d_model_user_id on three_d_model (user_id);

create table [user] (
    id bigint identity(1,1),
    name nvarchar(255),
    username nvarchar(255) not null,
    email nvarchar(255),
    phone nvarchar(255),
    avatar nvarchar(255),
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    deleted integer default 0,
    roles nvarchar(255) not null,
    primary key (id)
);
create unique index uk_user_active_username on [user](username) where deleted = 0;

create table user_agent_config (
    id bigint identity(1,1),
    user_id bigint not null,
    config_key nvarchar(128) not null,
    config_value nvarchar(max) not null,
    create_time datetime2(3) not null default sysdatetime(),
    update_time datetime2(3) not null default sysdatetime(),
    primary key (id),
    constraint uk_user_agent_config_owner_key unique (user_id, config_key)
);

create table video (
    id bigint identity(1,1),
    name nvarchar(255) not null,
    url nvarchar(500) not null,
    size bigint,
    type nvarchar(100),
    user_id bigint not null,
    create_time datetime2(3) default sysdatetime(),
    update_time datetime2(3) default sysdatetime(),
    deleted smallint default 0,
    primary key (id)
);
create index idx_video_user_id on video (user_id);

create table web_update_skip (
    id bigint identity(1,1),
    product_code nvarchar(64) not null,
    skipped_version nvarchar(64) not null,
    skipped_by bigint not null,
    skipped_at datetime2(3) not null default sysdatetime(),
    primary key (id),
    constraint uk_web_update_skip_product_version unique (product_code, skipped_version)
);

create table asset_version (
    id bigint primary key,
    owner_user_id bigint not null,
    kind nvarchar(24) not null,
    storage_key nvarchar(1024) not null,
    storage_hash char(64) not null unique,
    entry_path nvarchar(1024) not null,
    state nvarchar(16) not null,
    unreferenced_at bigint
);
create index idx_asset_gc on asset_version(state, unreferenced_at);

create table asset_version_file (
    version_id bigint not null,
    relative_path nvarchar(1024) not null,
    path_hash char(64) not null unique,
    media_type nvarchar(128) not null,
    byte_size bigint not null,
    primary key(version_id, path_hash),
    foreign key(version_id) references asset_version(id)
);

create table asset_ref (
    holder_type nvarchar(32) not null,
    holder_id bigint not null,
    revision bigint not null,
    purpose nvarchar(32) not null,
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
    stage nvarchar(32) primary key,
    last_id bigint not null,
    finished smallint not null default 0
);

-- Initial administrator and roles. Generated IDs remain available for later inserts.
insert into [user] (name, username, roles)
values (N'系统管理员', 'admin', 'ROLE_SYSTEM_ADMIN');

insert into local_auth (password, user_id)
select '!DATAVISOOL_INITIAL_ADMIN_PASSWORD_REQUIRED!', id from [user] where username = 'admin';

insert into auth_role (name, description)
values ('ROLE_SYSTEM_ADMIN', N'系统管理员'), ('ROLE_USER', N'普通用户');

insert into auth_user_role (user_id, role_id)
select u.id, r.id
from [user] u cross join auth_role r
where u.username = 'admin' and r.name = 'ROLE_SYSTEM_ADMIN';

-- Match the automatic update_time behavior of the other engines, including
-- multi-row updates. Leave explicit timestamps and unchanged records alone.
-- Each CREATE TRIGGER runs as its own batch on this migration connection.
-- @DELIMITER ;;
declare @targets table (table_name sysname, key_name sysname);
insert into @targets values
    (N'ai_model', N'id'),
    (N'app_plugin_installation', N'plugin_id'),
    (N'auth_permission', N'id'),
    (N'auth_role', N'id'),
    (N'auth_role_permission', N'id'),
    (N'auth_user_role', N'id'),
    (N'common_api', N'id'),
    (N'common_database', N'id'),
    (N'dynamic_script', N'id'),
    (N'font', N'id'),
    (N'local_auth', N'id'),
    (N'project', N'id'),
    (N'project_ai_memory', N'project_id'),
    (N'project_release', N'id'),
    (N'remote_component', N'id'),
    (N'remote_component_document', N'id'),
    (N'system_config', N'id'),
    (N'template', N'id'),
    (N'three_d_model', N'id'),
    (N'user', N'id'),
    (N'video', N'id');
declare @table sysname, @key sysname, @sql nvarchar(max);
while exists (select 1 from @targets)
begin
    select top (1) @table = table_name, @key = key_name from @targets;
    delete from @targets where table_name = @table;
    set @sql = N'create trigger dbo.' + quotename('trg_' + @table + '_update_time') +
        N' on dbo.' + quotename(@table) + N' after update as
        begin
            set nocount on;
            if trigger_nestlevel(@@PROCID) > 1 return;
            update t set update_time = sysdatetime()
            from dbo.' + quotename(@table) + N' t
            join inserted i on i.' + quotename(@key) + N' = t.' + quotename(@key) + N'
            join deleted d on d.' + quotename(@key) + N' = i.' + quotename(@key) + N'
            where (i.update_time = d.update_time or (i.update_time is null and d.update_time is null))
              and exists (select i.* except select d.*);
        end';
    exec sp_executesql @sql;
end;;
-- @DELIMITER ;
