/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record SetupStatus(String status, String stage, String error, String detail) {
    @FunctionalInterface
    public interface Source {
        SetupStatus get();
    }

    static SetupStatus required() {
        return new SetupStatus("setup_required", null, null, null);
    }

    static SetupStatus initializing(String stage) {
        return new SetupStatus("initializing", stage, null, null);
    }

    static SetupStatus failed(String error, String detail) {
        return new SetupStatus("startup_failed", null, error, detail);
    }

    public static SetupStatus ready() {
        return new SetupStatus("ready", null, null, null);
    }
}
