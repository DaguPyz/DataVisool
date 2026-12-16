package com.zsq.model;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.langchain4j.http.client.HttpClientBuilderLoader;
import dev.langchain4j.http.client.HttpMethod;
import dev.langchain4j.http.client.HttpRequest;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;

/** LangChain4j 1.15.1 的 AnthropicModelCatalog 只返回第一页，使用同一套传输层按游标读取。 */
final class AnthropicModelPages {
    private static final ObjectMapper JSON = new ObjectMapper();
    private AnthropicModelPages() {}

    static List<String> list(String url, String key, Duration connectTimeout, Duration timeout) {
        long deadline = System.nanoTime() + timeout.toNanos();
        var ids = new ArrayList<String>();
        var cursors = new HashSet<String>();
        String after = null;
        while (true) {
            // 所有分页共用一次查询的时间，后续页不能再等待完整的超时时长。
            var remaining = Duration.ofNanos(deadline - System.nanoTime());
            if (remaining.toMillis() < 1)
                throw new dev.langchain4j.exception.TimeoutException("获取型号列表超时");
            var client = HttpClientBuilderLoader.loadHttpClientBuilder()
                    .connectTimeout(connectTimeout).readTimeout(remaining).build();
            var request = HttpRequest.builder().method(HttpMethod.GET).url(url, "models")
                    .addHeader("x-api-key", key).addHeader("anthropic-version", "2023-06-01")
                    .addQueryParam("limit", "100");
            if (after != null) request.addQueryParam("after_id", after);
            try {
                var page = JSON.readTree(client.execute(request.build()).body());
                if (!page.path("data").isArray()) throw new IllegalStateException("型号列表格式错误");
                page.path("data").forEach(model -> ids.add(model.path("id").textValue()));
                if (!page.path("has_more").asBoolean()) return ids;
                after = page.path("last_id").asText("");
                if (after.isBlank() || !cursors.add(after)) throw new IllegalStateException("型号列表分页异常");
            } catch (JsonProcessingException error) {
                throw new IllegalStateException("型号列表格式错误");
            }
        }
    }
}
