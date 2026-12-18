/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.global.AppStatusCode;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.Locale;
import java.util.regex.Pattern;

/** Storage is one file or one package directory. Only packages have an entry inside it. */
public record AssetPath(String storage, String entry) {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("uuuu/MM/dd", Locale.ROOT)
            .withResolverStyle(ResolverStyle.STRICT);
    private static final Pattern YEAR = Pattern.compile("[0-9]{4}(?:/.*)?");

    /** Compute the date once so the physical location and stored key agree across midnight. */
    public static String uploadPrefix(Path root) {
        String prefix = LocalDate.now().format(DATE);
        Path directory = root.toAbsolutePath().normalize();
        try {
            if (Files.isSymbolicLink(directory)) throw AssetKind.invalid();
            Files.createDirectories(directory);
            for (String part : prefix.split("/")) {
                directory = directory.resolve(part);
                if (Files.isSymbolicLink(directory)) throw AssetKind.invalid();
                Files.createDirectories(directory);
            }
        } catch (IOException e) {
            throw new AppException(AppStatusCode.SYSTEM_ERR, "无法创建资源日期目录：" + e.getMessage());
        }
        return prefix + "/";
    }

    /** Legacy keys start directly with the filename or package ID. Never treat a date as a package. */
    public static AssetPath parse(AssetKind kind, String relative) {
        AssetKind.safe(relative);
        int start = 0;
        if (YEAR.matcher(relative).matches()) {
            if (relative.length() <= 11 || relative.charAt(10) != '/') throw AssetKind.invalid();
            try {
                LocalDate.parse(relative.substring(0, 10), DATE);
            } catch (DateTimeParseException e) {
                throw AssetKind.invalid();
            }
            start = 11;
        }
        int separator = relative.indexOf('/', start);
        if (separator < 0) return new AssetPath(relative, null);
        if (kind != AssetKind.COMPONENT && kind != AssetKind.MODEL) throw AssetKind.invalid();
        return new AssetPath(relative.substring(0, separator), relative.substring(separator + 1));
    }

    public boolean isPackage() {
        return entry != null;
    }
}
