-- Licensed under the DataVisool License. See the LICENSE file distributed with this software.
alter table common_database
    modify username varchar(255) not null comment '用户名',
    modify des varchar(500) null comment '数据源链接描述';
