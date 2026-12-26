/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.zsq.datavisoolservice.model.po.UserAgentConfigPO;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface UserAgentConfigMapper extends BaseMapper<UserAgentConfigPO> {
    /** 同一用户的同一配置原子写入，避免并发首次保存产生重复记录。 */
    @Insert("""
            insert into user_agent_config (user_id, config_key, config_value)
            values (#{userId}, #{key}, #{value})
            on duplicate key update config_value = #{value}, update_time = CURRENT_TIMESTAMP
            """)
    @Insert(value = """
            insert into user_agent_config (user_id, config_key, config_value)
            values (#{userId}, #{key}, #{value})
            on conflict (user_id, config_key) do update
            set config_value = excluded.config_value, update_time = CURRENT_TIMESTAMP
            """, databaseId = "POSTGRESQL")
    @Insert(value = """
            MERGE INTO user_agent_config WITH (HOLDLOCK) AS target
            USING (VALUES (#{userId}, #{key}, #{value})) AS source(user_id, config_key, config_value)
            ON target.user_id = source.user_id AND target.config_key = source.config_key
            WHEN MATCHED THEN UPDATE SET config_value = source.config_value, update_time = SYSDATETIME()
            WHEN NOT MATCHED THEN INSERT (user_id, config_key, config_value)
                VALUES (source.user_id, source.config_key, source.config_value);
            """, databaseId = "SQLSERVER")
    int upsert(@Param("userId") Long userId, @Param("key") String key, @Param("value") String value);
}
