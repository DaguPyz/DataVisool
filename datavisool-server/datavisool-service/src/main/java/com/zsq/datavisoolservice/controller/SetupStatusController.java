/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.controller;

import com.zsq.datavisoolsetup.SetupStatus;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public final class SetupStatusController {
    private final ObjectProvider<SetupStatus.Source> source;

    public SetupStatusController(ObjectProvider<SetupStatus.Source> source) {
        this.source = source;
    }

    @GetMapping("/api/setup/status")
    public ResponseEntity<SetupStatus> status() {
        SetupStatus.Source current = source.getIfAvailable();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(current == null ? SetupStatus.ready() : current.get());
    }
}
