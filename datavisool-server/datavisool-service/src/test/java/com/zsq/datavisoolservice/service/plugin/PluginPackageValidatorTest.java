/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.plugin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.junit.jupiter.api.Assertions.*;

class PluginPackageValidatorTest {
    private static final Path FIXTURES = Path.of("../../script/verification/fixtures/plugin-package");
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void checksSharedProtocolCases(@TempDir Path temp) throws Exception {
        Path root = FIXTURES.resolve("sales-chart");
        Map<String, String> sample = new LinkedHashMap<>();
        try (var paths = Files.walk(root)) {
            for (Path file : paths.filter(Files::isRegularFile).toList()) {
                sample.put(root.relativize(file).toString().replace('\\', '/'), Files.readString(file));
            }
        }
        for (JsonNode test : JSON.readTree(FIXTURES.resolve("cases.json").toFile())) {
            String name = test.get("name").asText();
            Map<String, String> files = new LinkedHashMap<>(sample);
            ObjectNode manifest = (ObjectNode) JSON.readTree(files.get("manifest.json"));
            if (test.has("manifest")) manifest.setAll((ObjectNode) test.get("manifest"));
            files.put("manifest.json", manifest.toString());
            if (test.has("source")) files.put("esm/entry.js", test.get("source").asText());
            test.path("extra").fields().forEachRemaining(entry -> files.put(entry.getKey(), entry.getValue().asText()));
            if (test.has("omit")) files.remove(test.get("omit").asText());
            Path zip = temp.resolve(name + ".zip");
            try (var output = new ZipOutputStream(Files.newOutputStream(zip))) {
                for (var entry : files.entrySet()) {
                    output.putNextEntry(new ZipEntry(entry.getKey()));
                    output.write(entry.getValue().getBytes(StandardCharsets.UTF_8));
                    output.closeEntry();
                }
            }
            if (test.has("error")) {
                IOException error = assertThrows(IOException.class, () -> PluginPackageValidator.validate(zip), name);
                assertTrue(error.getMessage().contains(test.get("error").asText()), name + ": " + error.getMessage());
            } else {
                assertEquals(manifest, JSON.readTree(PluginPackageValidator.validate(zip)), name);
            }
        }
    }
}
