/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.dialect.DatabaseDialect;
import com.zsq.datavisoolcommon.model.response.ApiResponse;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.mapper.AuthRoleMapper;
import com.zsq.datavisoolservice.util.AppContextUtil;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.util.*;

@RestController
@RequiredArgsConstructor
public class AssetController {
    private final AssetVersions versions;
    private final AssetTickets tickets;
    private final ReleaseAssets releases;
    private final AuthRoleMapper roles;
    private final JdbcTemplate db;
    private final DatabaseDialect dialect;

    @PostMapping("/api/assets/session")
    public ApiResponse<Boolean> session(@RequestHeader("Authorization") String header) {
        if (!header.startsWith("Bearer ")) throw new AppException(401, "请登录");
        tickets.login(AppContextUtil.getCurrentUser().getId(), header.substring(7));
        return ApiResponse.success(true);
    }

    public record ImpactRequest(AssetSource type, List<Long> ids) {}
    public record Impact(long projects, long templates, long releases) {}

    @PostMapping("/api/assets/impact")
    public ApiResponse<Impact> impact(@RequestBody ImpactRequest input) {
        if (input.type() == null || !input.type().kind.publishable() || input.type() == AssetSource.DOCUMENT
                || input.ids() == null || input.ids().isEmpty() || input.ids().size() > 1000) throw AssetKind.invalid();
        List<Object> args = new ArrayList<>();
        args.add(AppContextUtil.getCurrentUser().getId());
        args.add(input.type().name());
        args.addAll(input.ids());
        String placeholders = String.join(",", Collections.nCopies(input.ids().size(), "?"));
        return ApiResponse.success(db.queryForObject("""
                select count(distinct case when r.holder_type='PROJECT' then r.holder_id end),
                       count(distinct case when r.holder_type='TEMPLATE' then r.holder_id end),
                       count(distinct a.main_release_id)
                from asset_ref lib join asset_version v on lib.version_id=v.id
                join asset_ref r on r.version_id=v.id
                left join asset_release a on r.holder_type='RELEASE' and r.holder_id=a.release_id
                where v.owner_user_id=? and lib.holder_type=? and lib.holder_id in (""" + placeholders + ")",
                (rs, n) -> new Impact(rs.getLong(1), rs.getLong(2), rs.getLong(3)), args.toArray()));
    }

    public record Renewal(long mainReleaseId, long contentRevision) {}

    @PostMapping("/api/release/access/renew")
    public ApiResponse<Boolean> renew(@RequestBody Renewal input) {
        releases.renew(input.mainReleaseId(), input.contentRevision());
        return ApiResponse.success(true);
    }

    @GetMapping({"${datavisool.resource-path.image:/static/images}/{*file}",
            "${datavisool.resource-path.video:/static/videos}/{*file}",
            "${datavisool.resource-path.model:/static/models}/{*file}",
            "${datavisool.resource-path.font:/static/font}/{*file}",
            "${datavisool.resource-path.remote-component:/static/components}/{*file}",
            "${datavisool.resource-path.dynamic-script:/static/lib}/{*file}",
            "${datavisool.resource-path.avatar:/static/avatar}/{*file}",
            "${datavisool.resource-path.cover:/static/covers}/{*file}",
            "${datavisool.resource-path.template-cover:/static/templateCover}/{*file}"})
    public ResponseEntity<Resource> privateFile(HttpServletRequest request) {
        Long user = tickets.user();
        if (user == null) return denied(401);
        String path = UriUtils.decode(request.getRequestURI().substring(request.getContextPath().length()), StandardCharsets.UTF_8);
        for (AssetKind kind : AssetKind.values()) {
            if (!path.startsWith(kind.prefix())) continue;
            var file = versions.find(kind.hashPath(path.substring(kind.prefix().length())));
            if (file == null || file.owner() != user.longValue()) return denied(404);
            if (db.queryForList(dialect.select("""
                    select holder_id from asset_ref where version_id=?
                    and holder_type not in ('RELEASE','DOCUMENT') limit 1
                    """), Long.class, file.id()).isEmpty()) return denied(404);
            return serve(file);
        }
        return denied(404);
    }

    @GetMapping("/static/managed/{type}/{id}/{version}/{*member}")
    public ResponseEntity<Resource> managed(@PathVariable String type, @PathVariable long id,
                                             @PathVariable long version, @PathVariable String member) {
        Long user = tickets.user();
        if (user == null) return denied(401);
        if (!Set.of("PROJECT", "TEMPLATE", "AVATAR").contains(type) || member.length() < 2) return denied(404);
        var file = versions.member(type, id, 0, version, AssetKind.safe(member.substring(1)));
        if (file == null || (file.owner() != user && roles.getUserRoles(user).stream()
                .noneMatch(role -> "ROLE_SYSTEM_ADMIN".equals(role.getName())))) return denied(404);
        return serve(file);
    }

    @GetMapping("/api/release/assets/{main}/{revision}/{page}/{version}/{*member}")
    public ResponseEntity<Resource> published(@PathVariable long main, @PathVariable long revision,
                                             @PathVariable long page, @PathVariable long version,
                                             @PathVariable String member) {
        var scope = releases.authorized(page);
        if (member.length() <= 1 || scope.main() != main || scope.revision() != revision) return denied(404);
        var file = versions.member("RELEASE", page, revision, version, AssetKind.safe(member.substring(1)));
        if (file == null || !file.kind().publishable()) return denied(404);
        return serve(file);
    }

    private ResponseEntity<Resource> serve(AssetVersions.File file) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate())
                .header("Cross-Origin-Resource-Policy", "same-origin")
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "sandbox; default-src 'none'")
                .contentType(MediaType.parseMediaType(file.mediaType()))
                .body(new FileSystemResource(file.checkedPath()));
    }

    @ExceptionHandler(AppException.class)
    public ResponseEntity<Resource> deniedAsset(AppException e) {
        return denied(404);
    }

    private ResponseEntity<Resource> denied(int status) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).build();
    }
}
