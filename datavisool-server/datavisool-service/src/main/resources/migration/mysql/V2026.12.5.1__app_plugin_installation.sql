-- Licensed under the DataVisool License. See the LICENSE file distributed with this software.
CREATE TABLE app_plugin_installation (
    plugin_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL COMMENT '清单中的插件 ID',
    plugin_version VARCHAR(64) NOT NULL COMMENT '当前安装版本',
    manifest_json JSON NOT NULL COMMENT '通过校验的插件清单',
    storage_key VARCHAR(512) NOT NULL COMMENT '解压文件所在的版本目录',
    enabled TINYINT(1) NOT NULL DEFAULT 1 COMMENT '0 停用，1 启用',
    create_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '首次安装时间',
    update_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '最后更新时间',
    PRIMARY KEY (plugin_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='应用插件安装记录表';
