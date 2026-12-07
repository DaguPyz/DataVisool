/*
 * Copyright © 2023-2026 xiaopujun
 * All rights reserved.
 * Licensed under the DataVisool License. See the LICENSE file distributed with this software.
 */

package com.zsq.datavisoolservice.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.zsq.datavisoolservice.model.po.ProjectPO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface ProjectMapper extends BaseMapper<ProjectPO> {
    @Select("""
            SELECT removed.id, removed.cover FROM project removed
            WHERE removed.deleted = 1 AND removed.cover IS NOT NULL AND removed.cover <> ''
              AND NOT EXISTS (SELECT 1 FROM project live WHERE live.deleted = 0 AND live.cover = removed.cover)
            """)
    List<ProjectPO> getUnusedDeletedCovers();
}
