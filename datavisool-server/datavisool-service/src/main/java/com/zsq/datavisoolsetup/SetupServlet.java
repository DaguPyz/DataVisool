/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

import com.fasterxml.jackson.core.JacksonException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zsq.datavisoolservice.config.RequestPathClassifier;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;

import java.io.IOException;
import java.util.Map;

final class SetupServlet extends HttpServlet {
    private static final int BODY_LIMIT = 16_384;
    private static final ObjectMapper JSON = new ObjectMapper();
    private final SetupBootstrap bootstrap;

    SetupServlet(SetupBootstrap bootstrap) {
        this.bootstrap = bootstrap;
    }

    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String path = request.getServletPath();
        if ("/api/setup/status".equals(path)) {
            var status = bootstrap.status();
            writeJson(response, "startup_failed".equals(status.status()) ? 503 : 200, status);
            return;
        }
        var category = RequestPathClassifier.classify(path);
        if (category == RequestPathClassifier.PathCategory.FRONTEND_ENTRY_PAGE
                || category == RequestPathClassifier.PathCategory.FRONTEND_ROUTE) {
            serve(response, "/index.html");
        } else if (category == RequestPathClassifier.PathCategory.FRONTEND_BUILD_ASSET
                && path.matches("/(?:favicon\\.ico|assets/[\\w./-]+)") && !path.contains("..")) {
            serve(response, path);
        } else {
            response.setStatus(404);
        }
    }

    private void serve(HttpServletResponse response, String path) throws IOException {
        try (var body = SetupServlet.class.getResourceAsStream("/webapp" + path)) {
            if (body == null) {
                response.setStatus(404);
                return;
            }
            response.setContentType(MediaTypeFactory.getMediaType(path).orElse(MediaType.APPLICATION_OCTET_STREAM).toString());
            response.setHeader("Cache-Control", path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
            body.transferTo(response.getOutputStream());
        }
    }

    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String path = request.getServletPath();
        if (!"/api/setup/database/test".equals(path) && !"/api/setup/initialize".equals(path)) {
            response.setStatus(404);
            return;
        }
        try {
            if (request.getContentType() == null
                    || !MediaType.APPLICATION_JSON.includes(MediaType.parseMediaType(request.getContentType()))) {
                writeJson(response, 415, new ErrorResponse("invalid_request", null));
                return;
            }
            byte[] body = request.getInputStream().readNBytes(BODY_LIMIT + 1);
            if (body.length > BODY_LIMIT) {
                writeJson(response, 413, new ErrorResponse("invalid_request", null));
                return;
            }
            if ("/api/setup/database/test".equals(path)) {
                SetupDatabase database = JSON.readValue(body, SetupDatabase.class);
                if (database == null) throw new SetupFailure("invalid_request");
                writeJson(response, 200, Map.of("database", bootstrap.testDatabase(database)));
            } else {
                InitializeRequest settings = JSON.readValue(body, InitializeRequest.class);
                if (settings == null || settings.database() == null) throw new SetupFailure("invalid_request");
                bootstrap.initialize(settings.database(), settings.adminPassword());
                writeJson(response, 202, bootstrap.status());
            }
        } catch (JacksonException | IllegalArgumentException error) {
            writeJson(response, 400, new ErrorResponse("invalid_request", null));
        } catch (SetupFailure error) {
            writeJson(response, "setup_unavailable".equals(error.getMessage()) ? 409 : 400,
                    new ErrorResponse(error.getMessage(), error.detail));
        }
    }

    private void writeJson(HttpServletResponse response, int code, Object content) throws IOException {
        response.setStatus(code);
        response.setHeader("Cache-Control", "no-store");
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        JSON.writeValue(response.getOutputStream(), content);
    }

    private record ErrorResponse(String error, String detail) {}

    private record InitializeRequest(SetupDatabase database, String adminPassword) {}
}
