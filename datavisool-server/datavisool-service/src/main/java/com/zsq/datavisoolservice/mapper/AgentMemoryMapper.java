package com.zsq.datavisoolservice.mapper;

import org.apache.ibatis.annotations.*;

@Mapper
public interface AgentMemoryMapper {
    @Select("select content from ai_agent_memory where scope_key=#{key}")
    String read(String key);
    @Delete("delete from ai_agent_memory where scope_key=#{key}")
    void delete(String key);
    @Insert("insert into ai_agent_memory(scope_key,content) values(#{key},#{content})")
    void insert(@Param("key") String key, @Param("content") String content);
}
