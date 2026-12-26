/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.zsq.datavisoolservice.model.po.ProjectReleasePO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface ProjectReleaseMapper extends BaseMapper<ProjectReleasePO> {

    // A referenced canvas shares the published lifetime of its main canvas.
    @Select("""
            SELECT r.id, r.name, r.encrypt, r.data_json, r.password, r.user_id, r.group_id,
                   CASE WHEN main_release.state = 0 THEN 0 ELSE r.state END AS state,
                   CASE WHEN main_release.id IS NULL THEN r.expiration_date
                        ELSE main_release.expiration_date END AS expiration_date,
                   COALESCE(main_release.update_time, r.update_time) AS update_time
            FROM project_release r
            LEFT JOIN project_release main_release
              ON main_release.group_id = r.group_id AND main_release.group_main = 1 AND main_release.deleted = 0
              AND (r.group_main IS NULL OR r.group_main <> 1)
            WHERE r.id = #{id} AND r.deleted = 0
            """)
    ProjectReleasePO selectRuntimeRelease(@Param("id") Long id);

    @Select("""
            SELECT EXISTS (
                SELECT 1 FROM project_release
                WHERE deleted = 0 AND (
                    JSON_CONTAINS(IF(JSON_VALID(data_json), data_json, NULL),
                                  JSON_OBJECT('value', #{path}), '$.dynamicScripts')
                    OR JSON_CONTAINS(IF(JSON_VALID(data_json), data_json, NULL),
                                     JSON_OBJECT('value', CONCAT('/', #{path})), '$.dynamicScripts')
                )
            )
            """)
    @Select(value = """
            SELECT EXISTS (
                SELECT 1 FROM project_release
                WHERE deleted = 0 AND datavisool_release_has_dynamic_script(data_json, #{path})
            )
            """, databaseId = "POSTGRESQL")
    @Select(value = """
            SELECT CASE WHEN EXISTS (
                SELECT 1 FROM project_release r
                CROSS APPLY OPENJSON(CASE WHEN ISJSON(r.data_json) = 1 THEN r.data_json END, '$.dynamicScripts')
                    WITH (script_path nvarchar(max) '$.value') AS script
                WHERE r.deleted = 0 AND script.script_path COLLATE Latin1_General_100_BIN2
                    IN (#{path}, CONCAT(N'/', #{path}))
            ) THEN 1 ELSE 0 END
            """, databaseId = "SQLSERVER")
    boolean hasDynamicScriptReference(@Param("path") String path);
}
