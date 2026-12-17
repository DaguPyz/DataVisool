/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.config.AppBaseConfig;
import com.zsq.datavisoolservice.global.AppException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.file.*;

@RestController
@RequiredArgsConstructor
public class PublicAssetController {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final AppBaseConfig paths;

    @GetMapping({"/static/logo/logo.png", "/static/logo/main-logo.png"})
    public ResponseEntity<Resource> logo(HttpServletRequest request) {
        return publicFile(Path.of(AppBaseConfig.getLogoPath()),
                request.getRequestURI().endsWith("/main-logo.png") ? "main-logo.png" : "logo.png");
    }

    @GetMapping("/static/app-plugins/{plugin}/{version}/{*member}")
    public ResponseEntity<Resource> plugin(@PathVariable String plugin, @PathVariable String version,
                                            @PathVariable String member) throws IOException {
        if (member.length() < 2) return unavailable();
        String path = AssetKind.safe(member.substring(1));
        String key = AssetKind.safe(plugin + "/" + version);
        if (!AssetVersions.runtimeMember(AssetKind.COMPONENT, path)
                || !db.queryForList("select plugin_id from app_plugin_installation where plugin_id=?",
                    String.class, plugin).contains(plugin)) return unavailable();
        // A disabled or upgraded installation still has live clients loading previously
        // published chunks. The installation owns all its immutable package versions.
        Path root = paths.getAppPluginsPath();
        Path directory = root.resolve(key);
        Path manifest = directory.resolve("manifest.json");
        if (Files.isSymbolicLink(root) || Files.isSymbolicLink(root.resolve(plugin))
                || Files.isSymbolicLink(directory) || !Files.isRegularFile(manifest, LinkOption.NOFOLLOW_LINKS))
            return unavailable();
        var info = json.readTree(manifest.toFile());
        if (!plugin.equals(info.path("id").asText()) || !version.equals(info.path("version").asText()))
            return unavailable();
        return publicFile(paths.getAppPluginsPath(), key + "/" + path);
    }

    private ResponseEntity<Resource> publicFile(Path root, String relative) {
        if (Files.isSymbolicLink(root)) return unavailable();
        for (String segment : relative.split("/")) {
            root = root.resolve(segment);
            if (Files.isSymbolicLink(root)) return unavailable();
        }
        if (!Files.isRegularFile(root)) return unavailable();
        MediaType type = relative.endsWith(".mjs") ? MediaType.parseMediaType("text/javascript")
                : MediaTypeFactory.getMediaType(relative).orElse(MediaType.APPLICATION_OCTET_STREAM);
        return ResponseEntity.ok().contentType(type).body(new FileSystemResource(root));
    }

    @ExceptionHandler({AppException.class, IOException.class})
    public ResponseEntity<Resource> unavailable() {
        return ResponseEntity.notFound().build();
    }
}
