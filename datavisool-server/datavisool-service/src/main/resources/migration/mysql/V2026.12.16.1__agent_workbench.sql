alter table ai_model add column variants_json text;
alter table ai_model add column default_variant varchar(255);
alter table ai_model add column config_revision bigint not null default 0;

-- 清理已停用和重复的旧默认值。同一用户首次并发创建连接也只能设置一个默认值。
update ai_model set is_default = 0
where is_default = 1 and deleted = 0 and user_id is not null and id not in (
    select keep_id from (
        select max(id) as keep_id from ai_model
        where is_default = 1 and deleted = 0 and enabled = 1 and user_id is not null
        group by user_id
    ) retained
);
alter table ai_model add column default_owner bigint generated always as
    (case when deleted = 0 and is_default = 1 then user_id else null end);
create unique index uk_ai_model_default_owner on ai_model (default_owner);

create table ai_agent_memory (
    scope_key varchar(128) primary key,
    content text not null
);
