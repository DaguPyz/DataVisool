/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.plugin;

import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.global.AppStatusCode;
import org.springframework.util.FileSystemUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

import static java.nio.file.StandardOpenOption.*;

/** Staging and the publication lock live outside the HTTP resource mapping, on the same volume. */
final class PluginPackageStorage {
    private static final int MAX_ENTRIES = 4096;
    private static final Object JVM_LOCK = new Object();
    final Path published;
    private final Path work;
    private final long maxUpload;
    private final long maxExpanded;

    PluginPackageStorage(Path published, long maxUpload, long maxExpanded) {
        this.published = published;
        this.work = published.resolveSibling(".app-plugin-work");
        this.maxUpload = maxUpload;
        this.maxExpanded = maxExpanded;
    }

    record Staging(Path path) implements AutoCloseable {
        Path content() { return path.resolve("content"); }
        public void close() throws IOException { FileSystemUtils.deleteRecursively(path); }
    }

    Staging staging() throws IOException {
        Files.createDirectories(work);
        return new Staging(Files.createTempDirectory(work, "change-"));
    }

    Path privatePath() { return work; }

    interface Change<T> { T run() throws IOException; }

    <T> T locked(Change<T> change) throws IOException {
        // Multiple processes sharing this resource root must not roll back each other's publications.
        synchronized (JVM_LOCK) {
            Files.createDirectories(work);
            try (var channel = FileChannel.open(work.resolve("publication.lock"), CREATE, WRITE);
                 var lock = channel.lock()) {
                return change.run();
            }
        }
    }

    String unpack(MultipartFile upload, Staging stage) throws IOException {
        if (upload.isEmpty() || upload.getSize() > maxUpload) throw invalid("插件 ZIP 为空或超过上传大小限制");
        Path archive = stage.path.resolve("upload.zip");
        try (var in = upload.getInputStream(); var out = Files.newOutputStream(archive, CREATE_NEW)) {
            copy(in, out, maxUpload, null);
        }
        try (ZipFile zip = new ZipFile(archive.toFile())) {
            if (zip.size() > MAX_ENTRIES) throw invalid("插件 ZIP 成员数超过 " + MAX_ENTRIES);
            long remaining = maxExpanded;
            for (var entries = zip.entries(); entries.hasMoreElements();) {
                long size = entries.nextElement().getSize();
                if (size < 0 || size > remaining) throw invalid("插件 ZIP 超过解压大小限制");
                remaining -= size;
            }
            // Validate the exact private ZIP whose central directory we extract below.
            String manifest;
            try { manifest = PluginPackageValidator.validate(archive); }
            catch (IOException e) { throw invalid(e.getMessage()); }
            Path content = Files.createDirectory(stage.content());
            remaining = maxExpanded;
            for (var entries = zip.entries(); entries.hasMoreElements();) {
                ZipEntry entry = entries.nextElement();
                Path target = content.resolve(entry.getName()).normalize();
                if (!target.startsWith(content) || target.equals(content)) throw invalid("插件文件超出包目录");
                if (entry.isDirectory()) {
                    Files.createDirectories(target);
                    continue;
                }
                Files.createDirectories(target.getParent());
                var crc = new CRC32();
                // Always create regular files. Archive permissions and link attributes are not restored.
                try (var in = zip.getInputStream(entry); var out = Files.newOutputStream(target, CREATE_NEW, WRITE)) {
                    long count = copy(in, out, Math.min(remaining, entry.getSize()), crc);
                    if (count != entry.getSize() || crc.getValue() != entry.getCrc()) throw invalid("插件文件校验失败：" + entry.getName());
                    remaining -= count;
                }
            }
            return manifest;
        } catch (java.util.zip.ZipException | IllegalArgumentException e) {
            throw invalid("无效的插件 ZIP：" + e.getMessage());
        }
    }

    private static long copy(InputStream in, OutputStream out, long limit, CRC32 crc) throws IOException {
        byte[] buffer = new byte[16384];
        long total = 0;
        for (int size; (size = in.read(buffer)) != -1;) {
            if (size > limit - total) throw invalid("插件文件大小超过限制");
            out.write(buffer, 0, size);
            if (crc != null) crc.update(buffer, 0, size);
            total += size;
        }
        return total;
    }

    static AppException invalid(String message) { return new AppException(AppStatusCode.INVALID_PARAM, message); }
}
