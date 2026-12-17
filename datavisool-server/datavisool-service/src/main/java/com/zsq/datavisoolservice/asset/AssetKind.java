/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.config.AppBaseConfig;
import com.zsq.datavisoolservice.global.AppException;

import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.function.Supplier;

/** Storage locations come from server configuration, never from a client's choice of directory. */
public enum AssetKind {
    IMAGE(() -> AppBaseConfig.IMAGE_PATH),
    VIDEO(() -> AppBaseConfig.VIDEO_PATH),
    MODEL(() -> AppBaseConfig.MODEL_PATH),
    FONT(() -> AppBaseConfig.FONT_PATH),
    COMPONENT(() -> AppBaseConfig.REMOTE_COMPONENT_PATH),
    SCRIPT(() -> AppBaseConfig.DYNAMIC_SCRIPT_PATH),
    AVATAR(() -> AppBaseConfig.AVATAR_PATH),
    COVER(() -> AppBaseConfig.COVER_PATH),
    TEMPLATE_COVER(() -> AppBaseConfig.TEMPLATE_COVER_PATH);

    private final Supplier<String> configured;

    AssetKind(Supplier<String> configured) {
        this.configured = configured;
    }

    public String prefix() {
        String prefix = configured.get();
        if (prefix == null) return "/static/" + switch (this) {
            case IMAGE -> "images";
            case VIDEO -> "videos";
            case MODEL -> "models";
            case COMPONENT -> "components";
            case SCRIPT -> "lib";
            case COVER -> "covers";
            case TEMPLATE_COVER -> "templateCover";
            default -> name().toLowerCase(java.util.Locale.ROOT);
        } + "/";
        return "/" + prefix.replaceAll("^/+|/+$", "") + "/";
    }

    Path root() {
        return Path.of(AppBaseConfig.ROOT_PATH, prefix()).toAbsolutePath().normalize();
    }

    public boolean publishable() {
        return this != AVATAR && this != COVER && this != TEMPLATE_COVER;
    }

    String stored(String value) {
        String path = value.replace('\\', '/').replaceFirst("^/+", "");
        if (path.startsWith(prefix().substring(1))) path = path.substring(prefix().length() - 1);
        return safe(path);
    }

    static String safe(String relative) {
        if (relative == null || relative.isBlank() || relative.length() > 1024
                || relative.matches("(?s).*[%\\\\:?#;\\p{Cntrl}].*")) throw invalid();
        for (String part : relative.split("/", -1))
            if (part.isBlank() || part.startsWith(".") || !part.equals(part.strip())) throw invalid();
        return relative;
    }

    Path resolve(String relative) {
        Path current = root();
        if (Files.isSymbolicLink(current)) throw invalid();
        for (String part : safe(relative).split("/")) {
            current = current.resolve(part);
            if (Files.isSymbolicLink(current)) throw invalid();
        }
        return current;
    }

    String storage(String relative) {
        int separator = relative.indexOf('/');
        if (separator < 0) return relative;
        if (this != COMPONENT && this != MODEL) throw invalid();
        return relative.substring(0, separator);
    }

    static String hash(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    String hashPath(String relative) {
        return hash(name() + "/" + safe(relative));
    }

    static AppException invalid() {
        return new AppException(400, "资源地址无效或文件不可用");
    }
}
