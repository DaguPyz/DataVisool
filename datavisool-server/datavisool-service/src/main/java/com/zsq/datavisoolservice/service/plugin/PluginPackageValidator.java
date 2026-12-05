/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.service.plugin;

import org.mozilla.javascript.Callable;
import org.mozilla.javascript.Context;
import org.mozilla.javascript.RhinoException;
import org.mozilla.javascript.Script;
import org.mozilla.javascript.Scriptable;
import org.mozilla.javascript.ScriptableObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/** Protocol G validation only. Uploaded modules are parsed as text and never run on the server. */
public final class PluginPackageValidator {
    private static final int MAX_TEXT_BYTES = 16 * 1024 * 1024;
    private static final Script VALIDATOR = compileValidator();

    private PluginPackageValidator() {}

    /** Returns the validated root manifest JSON for the installation record. */
    public static String validate(Path archive) throws IOException {
        try (ZipFile zip = new ZipFile(archive.toFile()); Context cx = Context.enter()) {
            configure(cx);
            Scriptable scope = cx.initSafeStandardObjects();
            VALIDATOR.exec(cx, scope);
            Scriptable protocol = (Scriptable) ScriptableObject.getProperty(scope, "PluginArchive");
            Callable validate = (Callable) ScriptableObject.getProperty(protocol, "validatePluginArchive");
            Scriptable paths = cx.newArray(scope, zip.stream().map(ZipEntry::getName).toArray());
            Callable read = (context, parent, self, args) -> {
                try {
                    return readText(zip, Context.toString(args[0]));
                } catch (IOException error) {
                    throw new UncheckedIOException(error);
                }
            };
            validate.call(cx, scope, protocol, new Object[]{paths, read});
            return readText(zip, "manifest.json");
        } catch (RhinoException error) {
            throw new IOException("插件包校验失败：" + error.details(), error);
        } catch (UncheckedIOException error) {
            throw error.getCause();
        } catch (StackOverflowError error) {
            throw new IOException("插件入口嵌套过深", error);
        }
    }

    private static String readText(ZipFile zip, String name) throws IOException {
        ZipEntry entry = zip.getEntry(name);
        if (entry == null) throw new IOException("缺少插件文件：" + name);
        if (entry.getSize() > MAX_TEXT_BYTES) throw new IOException("协议文本超过 16 MiB：" + name);
        try (InputStream stream = zip.getInputStream(entry)) {
            byte[] bytes = stream.readNBytes(MAX_TEXT_BYTES + 1);
            if (bytes.length > MAX_TEXT_BYTES) throw new IOException("协议文本超过 16 MiB：" + name);
            String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
            return text.startsWith("\uFEFF") ? text.substring(1) : text;
        }
    }

    private static void configure(Context cx) {
        cx.setLanguageVersion(Context.VERSION_ECMASCRIPT);
        cx.setOptimizationLevel(-1);
        cx.setClassShutter(className -> false);
    }

    private static Script compileValidator() {
        try (Context cx = Context.enter();
             InputStream in = PluginPackageValidator.class.getResourceAsStream("/plugin-package/protocol.js")) {
            configure(cx);
            if (in == null) throw new IllegalStateException("缺少 SDK 构建产物 plugin-package/protocol.js");
            return cx.compileString(new String(in.readAllBytes(), StandardCharsets.UTF_8), "protocol.js", 1, null);
        } catch (IOException error) {
            throw new UncheckedIOException(error);
        }
    }
}
