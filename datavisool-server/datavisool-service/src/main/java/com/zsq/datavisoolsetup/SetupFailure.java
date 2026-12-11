/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

final class SetupFailure extends RuntimeException {
    final String detail;

    SetupFailure(String code) {
        this(code, null);
    }

    SetupFailure(String code, String detail) {
        super(code);
        this.detail = detail;
    }
}
