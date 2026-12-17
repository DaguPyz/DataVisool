/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONArray;
import com.alibaba.fastjson.JSONObject;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.util.ProjectDataCodecUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriUtils;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.nio.file.Files;
import java.util.regex.Pattern;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.Function;

/** Traverse typed resource fields only. Ordinary text, inline code and external URLs are opaque. */
@Component
public class AssetDocument {
    private static final Set<String> FIELDS = Set.of("url", "src", "localUrl", "onLineUrl", "poster",
            "backgroundImage", "backgroundUrl", "image", "imageUrl", "iconUrl", "texture", "coverUrl", "fileUrl");
    private static final List<String> BUNDLE = List.of("images", "fonts", "components", "dynamicScripts", "scripts", "videos", "models");
    @jakarta.annotation.Resource
    private AssetVersions versions;
    private final Set<String> legacyOrigins = new HashSet<>();

    public AssetDocument(@Value("${datavisool.assets.legacy-origins:}") String origins) {
        for (String origin : origins.split(",")) if (!origin.isBlank())
            legacyOrigins.add(origin.trim().replaceFirst("/+$", "").toLowerCase(Locale.ROOT));
    }

    public record Link(AssetKind kind, String path, String field, Long template, boolean managed) {
        public String hash() { return kind.hashPath(path); }
    }

    public record Scan(Set<Link> files, Set<Long> screens) {}

    public Scan inspect(String raw, boolean release) {
        Set<Link> files = new LinkedHashSet<>();
        Set<Long> screens = new LinkedHashSet<>();
        transform(raw, release, link -> {
            files.add(link);
            return null;
        }, screens, false);
        return new Scan(files, screens);
    }

    public String rewrite(String raw, boolean release, Function<Link, String> resolve) {
        return transform(raw, release, resolve, new HashSet<>(), true);
    }

    private String transform(String raw, boolean release, Function<Link, String> resolve, Set<Long> screens, boolean rewrite) {
        if (raw == null || raw.isBlank()) return raw;
        try {
            JSONObject bundle = release ? JSON.parseObject(raw) : null;
            if (release) {
                for (String name : BUNDLE) {
                    JSONArray values = bundle.getJSONArray(name);
                    if (values == null) continue;
                    for (int i = 0; i < values.size(); i++) {
                        JSONObject value = values.getJSONObject(i);
                        if (value != null && value.get("value") instanceof String path)
                            value.put("value", map(path, name + "[" + i + "]", resolve));
                    }
                }
            }
            String encoded = release ? bundle.getString("projectJson") : raw;
            if (encoded == null || encoded.isBlank()) {
                if (release) throw AssetKind.invalid();
                return raw;
            }
            Object data = JSON.parse(ProjectDataCodecUtil.decode(encoded));
            walk(data, "$", false, resolve, screens);
            if (!rewrite) return raw;
            String result = JSON.toJSONString(data);
            if (ProjectDataCodecUtil.isCompressed(encoded)) result = ProjectDataCodecUtil.encode(result);
            if (!release) return result;
            bundle.put("projectJson", result);
            return JSON.toJSONString(bundle);
        } catch (AppException e) {
            throw e;
        } catch (RuntimeException e) {
            throw new AppException(400, "无法解析资源所属的项目数据");
        }
    }

    private void walk(Object value, String location, boolean media, Function<Link, String> resolve, Set<Long> screens) {
        if (value instanceof JSONObject object) {
            if (object.get("base") instanceof JSONObject base) {
                String type = base.getString("type");
                media = "BaseImage".equals(type) || "BaseVideo".equals(type) || "ThreeModel".equals(type);
                if ("ScreenReference".equals(type) && object.get("style") instanceof JSONObject style) {
                    String id = style.getString("screenId");
                    if (id != null && id.matches("[0-9]+")) screens.add(Long.valueOf(id));
                }
            }
            for (var entry : object.entrySet()) {
                String key = entry.getKey();
                Object child = entry.getValue();
                String field = location + "." + key;
                if ("$.canvasManager.assetDependencies".equals(field)) {
                    if (!(child instanceof JSONObject entries)) throw AssetKind.invalid();
                    for (var dependency : entries.entrySet()) {
                        String name = dependency.getKey();
                        if (!name.matches("[a-zA-Z0-9_-]{1,80}") || !(dependency.getValue() instanceof String url))
                            throw new AppException(400, "画布动态资源声明无效：" + field);
                        boolean[] local = {false};
                        String rewritten = map(url, field + "." + name, link -> {
                            if (!Set.of(AssetKind.IMAGE, AssetKind.VIDEO, AssetKind.MODEL).contains(link.kind()))
                                throw new AppException(400, "动态资源声明仅支持图片、视频和模型");
                            local[0] = true;
                            return resolve.apply(link);
                        });
                        if (!local[0]) throw new AppException(400, "动态资源必须使用本地素材地址：" + name);
                        dependency.setValue(rewritten);
                    }
                } else if (child instanceof String path && (FIELDS.contains(key) || media && ("value".equals(key) || "data".equals(key)))) {
                    entry.setValue(map(path, field, resolve));
                } else if (child instanceof JSONObject || child instanceof JSONArray) {
                    walk(child, field, media, resolve, screens);
                }
            }
        } else if (value instanceof JSONArray array) {
            for (int i = 0; i < array.size(); i++) walk(array.get(i), location + "[" + i + "]", media, resolve, screens);
        }
    }

    // Reject recognizable direct private loads. Never rewrite executable JS or try
    // to infer access from arbitrary text. Computed URLs require explicit declarations.
    private static final Pattern PRIVATE_LOAD = Pattern.compile(
            "(?i)(?:\\bfetch\\s*\\(|\\b(?:src|poster|href)\\s*=|\\bnew\\s+URL\\s*\\()"
                    + "\\s*['\"`]/?static/(?:images|videos|models|font|components|lib)/");

    void checkPublishedScript(AssetVersions.File file, long projectId) {
        try (var lines = Files.lines(file.checkedPath(), StandardCharsets.UTF_8)) {
            if (lines.anyMatch(line -> PRIVATE_LOAD.matcher(line).find()))
                throw new AppException(400, "页面 " + projectId + " 的本地脚本使用了私有地址，请通过 canvasManager.assetDependencies 声明并读取素材");
        } catch (IOException | UncheckedIOException e) {
            throw new AppException(400, "无法检查页面 " + projectId + " 的本地脚本，请检查文件及 UTF-8 编码");
        }
    }

    private boolean isSameOrigin(String origin) {
        if (!(org.springframework.web.context.request.RequestContextHolder.getRequestAttributes()
                instanceof org.springframework.web.context.request.ServletRequestAttributes attributes)) return false;
        var request = attributes.getRequest();
        String current = request.getRequestURL().toString();
        return current.substring(0, current.length() - request.getRequestURI().length()).equalsIgnoreCase(origin);
    }

    private String map(String original, String field, Function<Link, String> resolve) {
        String path = original.trim();
        if (path.startsWith("//") || path.startsWith("data:") || path.startsWith("blob:")) return original;
        if (path.regionMatches(true, 0, "http", 0, 4)) {
            if (!path.contains("/static/")) return original;
            URI uri = URI.create(path);
            String origin = uri.getScheme() + "://" + uri.getRawAuthority();
            if (!legacyOrigins.contains(origin.toLowerCase(Locale.ROOT)) && !isSameOrigin(origin)) return original;
            path = uri.getRawPath();
        }
        if (path.startsWith("static/")) path = "/" + path;
        if (!path.startsWith("/")) return original;
        if (path.startsWith("/api/release/assets/"))
            throw new AppException(400, "项目中不能保存临时发布地址：" + field);
        if (path.startsWith("/static/managed/")) {
            String[] parts = path.substring("/static/managed/".length()).split("/", 4);
            if (parts.length != 4 || !Set.of("PROJECT", "TEMPLATE").contains(parts[0])) throw AssetKind.invalid();
            long id = Long.parseLong(parts[1]);
            String member = AssetKind.safe(UriUtils.decode(parts[3], StandardCharsets.UTF_8));
            var file = versions.member(parts[0], id, 0, Long.parseLong(parts[2]), member);
            if (file == null || !file.kind().publishable()) throw AssetKind.invalid();
            String replacement = resolve.apply(new Link(file.kind(), file.relative(), field, "TEMPLATE".equals(parts[0]) ? id : null, true));
            return replacement == null ? original : replacement;
        }
        for (AssetKind kind : AssetKind.values()) {
            if (!path.startsWith(kind.prefix())) continue;
            if (!kind.publishable()) throw new AppException(400, "该字段不能引用个人或封面文件：" + field);
            String local = path.substring(kind.prefix().length()).split("[?#]", 2)[0];
            String name = AssetKind.safe(UriUtils.decode(local, StandardCharsets.UTF_8));
            String mapped = resolve.apply(new Link(kind, name, field, null, false));
            return mapped == null ? original : mapped;
        }
        return original;
    }
}
