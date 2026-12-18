/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.global.AppException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import static org.junit.jupiter.api.Assertions.*;

class AssetPathTest {
    @Test
    void singleFilesKeepTheirEntireRelativeKeyAndPackagesKeepNestedEntries() {
        for (String prefix : List.of("", "2024/02/29/")) {
            for (AssetKind kind : AssetKind.values()) {
                String file = prefix + "a.png";
                assertEquals(new AssetPath(file, null), AssetPath.parse(kind, file));
            }
            for (AssetKind kind : List.of(AssetKind.COMPONENT, AssetKind.MODEL)) {
                String root = prefix + "pack";
                assertEquals(new AssetPath(root, "sub/main.js"), AssetPath.parse(kind, root + "/sub/main.js"));
            }
        }
    }

    @Test
    void sharedDirectoriesMalformedDatesAndTraversalCannotBePackageKeys() {
        for (String path : List.of("2026", "2026/12", "2026/12/18", "2026/12/18/", "2026/02/29/a.js",
                "2026/9/01/a.js", "2026/09/01/../a.js", "2026/09/01//a.js")) {
            assertThrows(AppException.class, () -> AssetPath.parse(AssetKind.COMPONENT, path), path);
        }
        assertThrows(AppException.class, () -> AssetPath.parse(AssetKind.IMAGE, "2026/09/01/sub/a.png"));
    }

    @Test
    void usesServerCalendarDateAndRejectsSymbolicLinks(@TempDir Path root) throws IOException {
        var formatter = DateTimeFormatter.ofPattern("uuuu/MM/dd/", Locale.ROOT);
        String before = LocalDate.now().format(formatter);
        String prefix = AssetPath.uploadPrefix(root);
        assertTrue(prefix.equals(before) || prefix.equals(LocalDate.now().format(formatter)));
        assertTrue(Files.isDirectory(root.resolve(prefix)));
        Path other = Files.createDirectory(root.resolve("other"));
        Files.createSymbolicLink(other.resolve(prefix.substring(0, 4)), root);
        assertThrows(AppException.class, () -> AssetPath.uploadPrefix(other));
    }
}
