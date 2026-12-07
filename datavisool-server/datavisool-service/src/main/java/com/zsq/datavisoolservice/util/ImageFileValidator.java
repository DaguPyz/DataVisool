/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.util;

import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.global.AppStatusCode;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;

public final class ImageFileValidator {
    private ImageFileValidator() {}

    public static void validate(Path file, Set<String> formats, String invalidFormatMessage) {
        try (ImageInputStream stream = ImageIO.createImageInputStream(file.toFile())) {
            if (stream == null) throw new AppException(AppStatusCode.INVALID_PARAM, "图片文件无效");
            Iterator<ImageReader> readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw new AppException(AppStatusCode.INVALID_PARAM, invalidFormatMessage);
            ImageReader reader = readers.next();
            try {
                reader.setInput(stream, true, true);
                if (!formats.contains(reader.getFormatName().toLowerCase(Locale.ROOT)))
                    throw new AppException(AppStatusCode.INVALID_PARAM, invalidFormatMessage);
                long width = reader.getWidth(0);
                long height = reader.getHeight(0);
                if (width <= 0 || height <= 0 || width * height > 40_000_000L || reader.read(0) == null)
                    throw new AppException(AppStatusCode.INVALID_PARAM, "图片尺寸过大或文件无效");
            } finally {
                reader.dispose();
            }
        } catch (IOException | RuntimeException e) {
            if (e instanceof AppException appException) throw appException;
            throw new AppException(AppStatusCode.INVALID_PARAM, "图片文件无效");
        }
    }
}
