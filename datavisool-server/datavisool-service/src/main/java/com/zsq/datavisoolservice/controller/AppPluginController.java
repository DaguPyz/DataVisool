/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.controller;

import com.zsq.datavisoolcommon.model.response.ApiResponse;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.global.AppStatusCode;
import com.zsq.datavisoolservice.service.plugin.AppPluginInstallationService;
import com.zsq.datavisoolservice.service.plugin.AppPluginInstallationService.Installation;
import com.zsq.datavisoolservice.service.plugin.AppPluginInstallationService.PackageEntry;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

@RestController
@RequestMapping("/api/app-plugins")
@PreAuthorize("hasRole('SYSTEM_ADMIN')")
public class AppPluginController {
    private final AppPluginInstallationService plugins;

    public AppPluginController(AppPluginInstallationService plugins) {
        this.plugins = plugins;
    }

    @PostMapping
    public ApiResponse<PackageEntry> install(@RequestParam("file") MultipartFile file) throws IOException {
        return ApiResponse.success(plugins.install(file));
    }

    @PostMapping("/{id}/versions")
    public ApiResponse<PackageEntry> update(@PathVariable("id") String id, @RequestParam("file") MultipartFile file) throws IOException {
        return ApiResponse.success(plugins.update(id, file));
    }

    @GetMapping
    public ApiResponse<List<Installation>> list() {
        return ApiResponse.success(plugins.list());
    }

    @GetMapping("/{id}/detail")
    public ApiResponse<Installation> detail(@PathVariable("id") String id) {
        return ApiResponse.success(plugins.get(id));
    }

    @GetMapping("/enabled")
    @PreAuthorize("permitAll()")
    public ApiResponse<List<PackageEntry>> enabled() {
        return ApiResponse.success(plugins.enabled());
    }

    public record EnableSetting(Boolean enabled) {}

    @PostMapping("/{id}/enabled")
    public ApiResponse<Boolean> setEnabled(@PathVariable("id") String id, @RequestBody(required = false) EnableSetting setting) throws IOException {
        if (setting == null || setting.enabled() == null) throw new AppException(AppStatusCode.INVALID_PARAM, "请指定启用状态");
        plugins.setEnabled(id, setting.enabled());
        return ApiResponse.success(true);
    }

    @PostMapping("/{id}/uninstall")
    public ApiResponse<Boolean> uninstall(@PathVariable("id") String id) throws IOException {
        plugins.uninstall(id);
        return ApiResponse.success(true);
    }
}
