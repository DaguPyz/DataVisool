-- Licensed under the DataVisool License. See the LICENSE file distributed with this software.
-- Current application schema for new PostgreSQL installations.

-- Preserve automatic update_time when an existing row changes.
-- Use a separate ScriptRunner delimiter for the semicolons inside the function.
-- @DELIMITER ;;
create function datavisool_touch_update_time() returns trigger
    language plpgsql
    as $$
begin
    if new is distinct from old and new.update_time is not distinct from old.update_time then
        new.update_time := statement_timestamp();
    end if;
    return new;
end;
$$;;

create or replace function datavisool_release_has_dynamic_script(release_json text, script_path text) returns boolean
    language plpgsql immutable strict
    as $$
begin
    return jsonb_path_exists(release_json::jsonb -> 'dynamicScripts',
        '$[*] ? (@.value == $path || @.value == $prefixed_path)',
        jsonb_build_object('path', script_path, 'prefixed_path', '/' || script_path));
exception
    when invalid_text_representation then
        return false;
    when untranslatable_character or numeric_value_out_of_range then
        -- Keep the old file if a value in the release cannot be represented as JSONB.
        return true;
end;
$$;;
-- @DELIMITER ;

create table ai_agent_attachment (
    attachment_id varchar(64) not null,
    thread_id varchar(64) not null,
    turn_id varchar(64),
    content_json text not null,
    created_at bigint not null,
    primary key (attachment_id)
);
comment on table ai_agent_attachment is 'AI Agent附件引用';
create index idx_ai_agent_attachment_turn on ai_agent_attachment (thread_id, turn_id);

create table ai_agent_checkpoint (
    checkpoint_id varchar(64) not null,
    run_id varchar(64) not null,
    state_json text not null,
    revision bigint not null default 0,
    status varchar(32) not null default 'active',
    created_at bigint not null,
    primary key (checkpoint_id)
);
comment on table ai_agent_checkpoint is 'AI Agent检查点';
create index idx_ai_agent_checkpoint_run on ai_agent_checkpoint (run_id, revision);

create table ai_agent_event (
    event_id varchar(64) not null,
    thread_id varchar(64) not null,
    turn_id varchar(64),
    run_id varchar(64),
    sequence_no bigint not null,
    event_type varchar(128) not null,
    payload_json text not null,
    created_at bigint not null,
    primary key (event_id),
    constraint uk_ai_agent_event_sequence unique (thread_id, sequence_no)
);
comment on table ai_agent_event is 'AI Agent事件流';
create index idx_ai_agent_event_thread on ai_agent_event (thread_id, sequence_no);
create index idx_ai_agent_event_run on ai_agent_event (run_id, sequence_no);

create table ai_agent_item (
    item_id varchar(64) not null,
    thread_id varchar(64) not null,
    turn_id varchar(64) not null,
    item_type varchar(64) not null,
    content_json text not null,
    sequence_no bigint not null,
    created_at bigint not null,
    primary key (item_id),
    constraint uk_ai_agent_item_sequence unique (turn_id, sequence_no)
);
comment on table ai_agent_item is 'AI Agent展示项';
create index idx_ai_agent_item_thread on ai_agent_item (thread_id, created_at);
create index idx_ai_agent_item_turn on ai_agent_item (turn_id, sequence_no);

create table ai_agent_operation (
    operation_id varchar(128) not null,
    project_id varchar(64) not null,
    thread_id varchar(64) not null,
    turn_id varchar(64) not null,
    run_id varchar(64) not null,
    operation_type varchar(128) not null,
    status varchar(32) not null,
    request_json text not null,
    result_json text,
    base_revision varchar(128),
    result_revision varchar(128),
    created_at bigint not null,
    updated_at bigint not null,
    primary key (operation_id)
);
comment on table ai_agent_operation is 'AI Agent画布操作幂等记录';
create index idx_ai_agent_operation_scope on ai_agent_operation (project_id, thread_id, turn_id);
create index idx_ai_agent_operation_run on ai_agent_operation (run_id, created_at);

create table ai_agent_pending_input (
    input_id varchar(64) not null,
    thread_id varchar(64) not null,
    turn_id varchar(64) not null,
    run_id varchar(64) not null,
    prompt_json text not null,
    status varchar(32) not null default 'pending',
    answer_json text,
    created_at bigint not null,
    updated_at bigint not null,
    primary key (input_id)
);
comment on table ai_agent_pending_input is 'AI Agent待用户输入';
create index idx_ai_agent_pending_input_turn on ai_agent_pending_input (turn_id, status, created_at);

create table ai_agent_run (
    run_id varchar(64) not null,
    turn_id varchar(64) not null,
    status varchar(32) not null default 'queued',
    cancel_requested integer not null default 0,
    consumed_steer_version integer not null default 0,
    worker_id varchar(64),
    lease_expires_at bigint,
    checkpoint_id varchar(64),
    created_at bigint not null,
    started_at bigint,
    ended_at bigint,
    limits_json text,
    usage_json text,
    primary key (run_id)
);
comment on table ai_agent_run is 'AI Agent运行';
create index idx_ai_agent_run_turn on ai_agent_run (turn_id);
create index idx_ai_agent_run_status on ai_agent_run (status, created_at);
create index idx_ai_agent_run_lease on ai_agent_run (status, lease_expires_at);

create table ai_agent_thread (
    thread_id varchar(64) not null,
    project_id varchar(64) not null,
    user_id varchar(64) not null,
    title varchar(255),
    status varchar(32) not null default 'active',
    current_turn_id varchar(64),
    event_sequence_no bigint not null default 0,
    created_at bigint not null,
    updated_at bigint not null,
    primary key (thread_id),
    constraint uk_ai_agent_thread_scope unique (thread_id, user_id, project_id)
);
comment on table ai_agent_thread is 'AI Agent会话';
create index idx_ai_agent_thread_project on ai_agent_thread (user_id, project_id, status, updated_at);

create table ai_agent_turn (
    turn_id varchar(64) not null,
    thread_id varchar(64) not null,
    request_id varchar(64),
    input_text text not null,
    input_attachments text,
    context_json text,
    status varchar(32) not null default 'queued',
    steer_version integer not null default 0,
    created_at bigint not null,
    started_at bigint,
    ended_at bigint,
    primary key (turn_id),
    constraint uk_ai_agent_turn_request unique (thread_id, request_id)
);
comment on table ai_agent_turn is 'AI Agent轮次';
create index idx_ai_agent_turn_thread on ai_agent_turn (thread_id, created_at);
create index idx_ai_agent_turn_status on ai_agent_turn (status, created_at);

create table ai_model (
    id bigint generated by default as identity,
    name varchar(255) not null,
    provider varchar(128) not null,
    base_url varchar(512),
    api_key text,
    description text,
    temperature double precision not null default 0.7,
    max_tokens bigint,
    enabled integer not null default 1,
    is_default integer not null default 0,
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    user_id bigint,
    primary key (id)
);
comment on table ai_model is 'AI模型';
create index idx_ai_model_deleted_update_time on ai_model (deleted, is_default, enabled, update_time);
create index idx_ai_model_user_deleted_update_time on ai_model (user_id, deleted, is_default, enabled, update_time);
create trigger trg_ai_model_update_time before update on ai_model
    for each row execute function datavisool_touch_update_time();

create table app_plugin_installation (
    plugin_id varchar(128) COLLATE "C" not null,
    plugin_version varchar(64) not null,
    manifest_json text not null check (manifest_json::json is not null),
    storage_key varchar(512) not null,
    enabled smallint not null default 1,
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    primary key (plugin_id)
);
comment on table app_plugin_installation is '应用插件安装记录表';
create trigger trg_app_plugin_installation_update_time before update on app_plugin_installation
    for each row execute function datavisool_touch_update_time();

create table auth_permission (
    id integer generated by default as identity,
    name varchar(50) not null,
    description varchar(255),
    deleted integer not null default 0,
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    primary key (id)
);
create trigger trg_auth_permission_update_time before update on auth_permission
    for each row execute function datavisool_touch_update_time();

create table auth_revoked_token (
    token_hash char(64) not null,
    expires_at bigint not null,
    primary key (token_hash)
);
create index idx_auth_revoked_token_expires_at on auth_revoked_token (expires_at);

create table auth_role (
    id integer generated by default as identity,
    name varchar(50) not null,
    description varchar(255),
    deleted integer not null default 0,
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    primary key (id)
);
create trigger trg_auth_role_update_time before update on auth_role
    for each row execute function datavisool_touch_update_time();

create table auth_role_permission (
    id integer generated by default as identity,
    role_id integer not null,
    permission_id integer not null,
    deleted integer not null default 0,
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    primary key (id),
    constraint idx_role_permission unique (role_id, permission_id)
);
create trigger trg_auth_role_permission_update_time before update on auth_role_permission
    for each row execute function datavisool_touch_update_time();

create table auth_user_role (
    id integer generated by default as identity,
    user_id integer not null,
    role_id integer not null,
    deleted integer not null default 0,
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    primary key (id),
    constraint idx_user_role unique (user_id, role_id)
);
create trigger trg_auth_user_role_update_time before update on auth_user_role
    for each row execute function datavisool_touch_update_time();

create table common_api (
    id bigint generated by default as identity,
    name varchar(255),
    url text not null,
    method varchar(10) not null,
    params text,
    headers text,
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    user_id bigint,
    primary key (id)
);
comment on table common_api is '公共API';
create trigger trg_common_api_update_time before update on common_api
    for each row execute function datavisool_touch_update_time();

create table common_database (
    id bigint generated by default as identity,
    name varchar(255),
    type varchar(100) not null,
    ip varchar(225) not null,
    port varchar(20) not null,
    database_name varchar(225) not null,
    username varchar(255) not null,
    password varchar(255) not null,
    url varchar(255),
    allow_sql_script boolean not null default false,
    des varchar(500),
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    user_id bigint,
    primary key (id)
);
comment on table common_database is '数据源管理';
create trigger trg_common_database_update_time before update on common_database
    for each row execute function datavisool_touch_update_time();

create table dynamic_script (
    id bigint generated by default as identity,
    name varchar(255),
    url varchar(255) not null,
    type varchar(255) not null,
    project_id bigint,
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    user_id bigint,
    primary key (id)
);
comment on table dynamic_script is '动态脚本';
create trigger trg_dynamic_script_update_time before update on dynamic_script
    for each row execute function datavisool_touch_update_time();

create table font (
    id bigint generated by default as identity,
    name varchar(255),
    url varchar(255) not null,
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    user_id bigint,
    primary key (id)
);
comment on table font is '字体';
create trigger trg_font_update_time before update on font
    for each row execute function datavisool_touch_update_time();

create table image (
    id bigint generated by default as identity,
    url varchar(255) not null,
    name varchar(255),
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    deleted integer not null default 0,
    hash varchar(255),
    user_id bigint,
    primary key (id)
);

create table local_auth (
    id bigint generated by default as identity,
    password varchar(255) not null,
    user_id bigint not null,
    deleted integer not null default 0,
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    primary key (id)
);
create trigger trg_local_auth_update_time before update on local_auth
    for each row execute function datavisool_touch_update_time();

create table project (
    id bigint generated by default as identity,
    name varchar(255) not null,
    des varchar(255),
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    deleted integer not null default 0,
    data_json text,
    cover varchar(255),
    user_id bigint not null,
    pid bigint,
    primary key (id)
);
create trigger trg_project_update_time before update on project
    for each row execute function datavisool_touch_update_time();

create table project_ai_memory (
    project_id bigint not null,
    summary text not null,
    style_tone text not null,
    layout_tone text not null,
    color_system text not null,
    components text not null,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    primary key (project_id)
);
comment on table project_ai_memory is '项目AI记忆';
create trigger trg_project_ai_memory_update_time before update on project_ai_memory
    for each row execute function datavisool_touch_update_time();

create table project_release (
    id bigint generated by default as identity,
    name varchar(255),
    state integer not null default 1,
    encrypt boolean not null default false,
    password varchar(255),
    data_json text,
    project_id bigint not null,
    expiration_date integer,
    user_id bigint not null,
    group_id bigint,
    group_main smallint,
    project_map text,
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    primary key (id)
);
comment on table project_release is '项目发布管理';
create index idx_project_release_group_main on project_release (group_id, group_main, deleted);
create trigger trg_project_release_update_time before update on project_release
    for each row execute function datavisool_touch_update_time();

create table project_release_runtime_common_api (
    id bigint generated by default as identity,
    release_id bigint not null,
    common_api_id bigint not null,
    name varchar(255),
    url text,
    method varchar(32),
    params text,
    headers text,
    source_path varchar(1024),
    create_time timestamp not null default current_timestamp,
    primary key (id),
    constraint uk_release_runtime_common_api unique (release_id, common_api_id)
);
comment on table project_release_runtime_common_api is '发布项目运行态公共API快照';
create index idx_release_runtime_common_api_release on project_release_runtime_common_api (release_id);
create index idx_release_runtime_common_api_common_api on project_release_runtime_common_api (common_api_id);

create table project_release_runtime_datasource (
    id bigint generated by default as identity,
    release_id bigint not null,
    runtime_data_source_id varchar(128) not null,
    target_db bigint not null,
    sql_template text not null,
    variable_keys text,
    source_path varchar(1024),
    create_time timestamp not null default current_timestamp,
    primary key (id),
    constraint uk_release_runtime_datasource unique (release_id, runtime_data_source_id)
);
comment on table project_release_runtime_datasource is '发布项目运行态数据源';
create index idx_release_runtime_datasource_release on project_release_runtime_datasource (release_id);
create index idx_release_runtime_datasource_runtime_id on project_release_runtime_datasource (runtime_data_source_id);
create index idx_release_runtime_datasource_target_db on project_release_runtime_datasource (target_db);

create table remote_component (
    id bigint generated by default as identity,
    component_name varchar(255),
    url varchar(255) not null,
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    user_id bigint,
    primary key (id)
);
comment on table remote_component is '远程组件管理';
create trigger trg_remote_component_update_time before update on remote_component
    for each row execute function datavisool_touch_update_time();

create table remote_component_document (
    id bigint generated by default as identity,
    remote_component_id bigint not null,
    user_id bigint not null,
    component_type varchar(128) not null,
    component_version varchar(64) not null,
    package_url varchar(1024) not null,
    index_json text not null,
    deleted integer not null default 0,
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    primary key (id)
);
comment on table remote_component_document is '服务器组件文档动态索引';
create index idx_component_document_owner on remote_component_document (user_id, remote_component_id, component_version);
create index idx_component_document_package on remote_component_document (remote_component_id, deleted);
create trigger trg_remote_component_document_update_time before update on remote_component_document
    for each row execute function datavisool_touch_update_time();

create table system_config (
    id bigint generated by default as identity,
    name varchar(255) not null,
    value text not null,
    des varchar(255),
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    primary key (id)
);
comment on table system_config is '系统配置项';
create trigger trg_system_config_update_time before update on system_config
    for each row execute function datavisool_touch_update_time();

create table template (
    id bigint generated by default as identity,
    name varchar(255),
    description varchar(225),
    template_json text,
    cover_url varchar(255),
    user_id bigint not null,
    deleted integer not null default 0,
    update_time timestamp not null default current_timestamp,
    create_time timestamp not null default current_timestamp,
    primary key (id)
);
comment on table template is '模板库';
create trigger trg_template_update_time before update on template
    for each row execute function datavisool_touch_update_time();

create table three_d_model (
    id bigint generated by default as identity,
    name varchar(255) not null,
    url varchar(500) not null,
    size bigint,
    type varchar(100),
    user_id bigint not null,
    is_compressed smallint default 0,
    create_time timestamp default current_timestamp,
    update_time timestamp default current_timestamp,
    deleted smallint default 0,
    primary key (id)
);
comment on table three_d_model is '3D模型资源表';
create index idx_three_d_model_user_id on three_d_model (user_id);
create trigger trg_three_d_model_update_time before update on three_d_model
    for each row execute function datavisool_touch_update_time();

create table "user" (
    id bigint generated by default as identity,
    name varchar(255),
    username varchar(255) not null,
    email varchar(255),
    phone varchar(255),
    avatar varchar(255),
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    deleted integer default 0,
    roles varchar(255) not null,
    active_username varchar(255) generated always as (case when deleted = 0 then username end) stored,
    primary key (id),
    constraint uk_user_active_username unique (active_username)
);
create trigger trg_user_update_time before update on "user"
    for each row execute function datavisool_touch_update_time();

create table user_agent_config (
    id bigint generated by default as identity,
    user_id bigint not null,
    config_key varchar(128) not null,
    config_value text not null,
    create_time timestamp not null default current_timestamp,
    update_time timestamp not null default current_timestamp,
    primary key (id),
    constraint uk_user_agent_config_owner_key unique (user_id, config_key)
);
comment on table user_agent_config is '用户 Agent 配置项';

create table video (
    id bigint generated by default as identity,
    name varchar(255) not null,
    url varchar(500) not null,
    size bigint,
    type varchar(100),
    user_id bigint not null,
    create_time timestamp default current_timestamp,
    update_time timestamp default current_timestamp,
    deleted smallint default 0,
    primary key (id)
);
comment on table video is '视频资源表';
create index idx_video_user_id on video (user_id);
create trigger trg_video_update_time before update on video
    for each row execute function datavisool_touch_update_time();

create table web_update_skip (
    id bigint generated by default as identity,
    product_code varchar(64) not null,
    skipped_version varchar(64) not null,
    skipped_by bigint not null,
    skipped_at timestamp not null default current_timestamp,
    primary key (id),
    constraint uk_web_update_skip_product_version unique (product_code, skipped_version)
);
comment on table web_update_skip is 'Web版本升级跳过记录';

-- Initial administrator and roles. Generated IDs remain available for later inserts.
insert into "user" (name, username, roles)
values ('系统管理员', 'admin', 'ROLE_SYSTEM_ADMIN');

insert into local_auth (password, user_id)
select '!DATAVISOOL_INITIAL_ADMIN_PASSWORD_REQUIRED!', id from "user" where username = 'admin';

insert into auth_role (name, description)
values ('ROLE_SYSTEM_ADMIN', '系统管理员'), ('ROLE_USER', '普通用户');

insert into auth_user_role (user_id, role_id)
select u.id, r.id
from "user" u cross join auth_role r
where u.username = 'admin' and r.name = 'ROLE_SYSTEM_ADMIN';
