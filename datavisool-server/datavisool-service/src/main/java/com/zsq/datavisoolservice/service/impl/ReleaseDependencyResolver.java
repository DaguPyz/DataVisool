/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.impl;

import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.zsq.datavisoolcommon.model.dto.ProjectDependenciesDTO;
import com.zsq.datavisoolcommon.model.dto.ProjectDependencyItemDTO;
import com.zsq.datavisoolservice.asset.AssetDocument;
import com.zsq.datavisoolservice.asset.AssetKind;
import com.zsq.datavisoolservice.config.AppBaseConfig;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.model.dto.ProjectDependencyParamDTO;
import com.zsq.datavisoolservice.util.AppContextUtil;
import com.zsq.datavisoolservice.util.ProjectDataCodecUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;

/** Resolve the actual saved owner, even when an administrator publishes on their behalf. */
@Service
@RequiredArgsConstructor
public class ReleaseDependencyResolver {
    private final JdbcTemplate db;
    private final DatabaseDialect dialect;
    private final AssetDocument documents;

    public ProjectDependenciesDTO resolve(ProjectDependencyParamDTO input) {
        var user = AppContextUtil.getCurrentUser();
        var owners = db.queryForList(dialect.select("select user_id from project where id=? and deleted=0 for update"), Long.class, input.getId());
        if (user == null || owners.isEmpty() || (!user.isAdmin() && !user.getId().equals(owners.get(0))))
            throw new AppException(403, "无法访问该项目");
        long owner = owners.get(0);
        var output = new ProjectDependenciesDTO();
        output.setId(input.getId());
        output.setName(input.getName());
        output.setVersion(AppBaseConfig.VERSION);
        output.setProjectJson(input.getProjectJson());
        // Fixed files (including video posters and model entries) are registered from the
        // canvas itself. Keep the old images array for older clients without trusting it.
        output.setImages(documents.inspect(input.getProjectJson(), false).files().stream()
                .filter(link -> link.kind() == AssetKind.IMAGE && !link.managed())
                .map(AssetDocument.Link::path).distinct()
                .map(path -> new ProjectDependencyItemDTO(path, AssetKind.IMAGE.prefix() + path)).toList());
        var families = new HashSet<String>();
        var types = new HashSet<String>();
        collect(JSON.parse(ProjectDataCodecUtil.decode(input.getProjectJson())), families, types);
        var fonts = new ArrayList<ProjectDependencyItemDTO>();
        if (!families.isEmpty()) {
            db.query("select name,url from font where user_id=? and deleted=0 order by id", result -> {
                String name = result.getString(1);
                Map<String,String> alias = Map.of(name.toLowerCase(Locale.ROOT), "\u0001");
                if (families.stream().anyMatch(f -> !f.equals(ImportedFontFamilyRewriter.rewrite(f, alias))))
                    fonts.add(new ProjectDependencyItemDTO(name, AssetKind.FONT.prefix() + result.getString(2)));
            }, owner);
        }
        output.setFonts(fonts);
        output.setDynamicScripts(db.query(dialect.select("""
                select name,url,type from dynamic_script where user_id=? and deleted=0
                  and (project_id is null or project_id=?) order by id for share
                """), (r, n) -> new ProjectDependencyItemDTO(r.getString(1),
                ("LOCAL".equals(r.getString(3)) ? AssetKind.SCRIPT.prefix() : "") + r.getString(2)), owner, input.getId()));
        output.setComponents(components(owner, types, input));
        return output;
    }

    private List<ProjectDependencyItemDTO> components(long owner, Set<String> used, ProjectDependencyParamDTO dependency) {
        var requested = new HashSet<>(Objects.requireNonNullElse(dependency.getComponents(), List.<String>of()));
        Map<String,String> bindings = Objects.requireNonNullElse(dependency.getComponentBindings(), Map.of());
        if (!used.containsAll(bindings.keySet()) || !requested.containsAll(bindings.values()))
            throw new AppException(400, "存在未使用的服务器组件");
        List<ProjectDependencyItemDTO> result = new ArrayList<>();
        if (used.isEmpty() && requested.isEmpty()) return result;
        db.query("""
                select c.component_name,c.url,d.component_type from remote_component c
                left join remote_component_document d on d.remote_component_id=c.id
                 and d.package_url=c.url and d.user_id=c.user_id and d.deleted=0
                where c.user_id=? and c.deleted=0 order by c.id
                """, row -> {
            String key = row.getString(2), type = row.getString(3);
            boolean supplied = requested.remove(key);
            if (type != null) {
                if (!used.contains(type) || bindings.containsKey(type) && !key.equals(bindings.get(type))) {
                    if (supplied) throw new AppException(400, "组件类型与当前画布不一致");
                    return;
                }
            } else {
                // Old standalone JS packages have no machine-readable type. Require an
                // explicit binding to a used type and an active file from this owner's library.
                if (!supplied) return;
                if (!bindings.containsValue(key))
                    throw new AppException(400, "页面 " + dependency.getId() + " 的服务器组件缺少类型声明，请刷新编辑器");
            }
            result.add(new ProjectDependencyItemDTO(row.getString(1), AssetKind.COMPONENT.prefix() + key));
        }, owner);
        if (!requested.isEmpty() || result.size() < new HashSet<>(bindings.values()).size())
            throw new AppException(400, "页面 " + dependency.getId() + " 的服务器组件不可用，请重新选择");
        return result;
    }

    private void collect(Object value, Set<String> families, Set<String> types) {
        if (value instanceof JSONObject obj) {
            if (obj.get("base") instanceof JSONObject base && base.get("type") instanceof String type) types.add(type);
            if (obj.get("fontFamily") instanceof String family) families.add(family);
            obj.values().forEach(child -> collect(child, families, types));
        } else if (value instanceof List<?> items) {
            items.forEach(child -> collect(child, families, types));
        }
    }
}
