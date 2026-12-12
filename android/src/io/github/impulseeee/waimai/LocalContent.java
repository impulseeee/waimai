package io.github.impulseeee.waimai;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** A secure origin lets modules, workers, clipboard and localStorage work offline. */
final class LocalContent {
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/index.html";

    static final String POLICY =
        "default-src 'self'; connect-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
        + "worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
        + "object-src 'none'; frame-src 'none'; frame-ancestors 'none'; "
        + "base-uri 'none'; form-action 'none'";

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".gz")) return "application/gzip";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            null, new ByteArrayInputStream(new byte[0]));
    }

    static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority());
    }

    // Never return null from this handler. Chromium must not fall through to
    // an external request if a path is invalid or missing from the package.
    static WebResourceResponse open(AssetManager assets, WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (!"GET".equals(request.getMethod()) || !isLocal(uri)) return missing();
        String path = uri.getPath();
        if ("/".equals(path)) path = "/index.html";
        if (path == null || !path.matches("/[a-zA-Z0-9._/-]+") || path.contains("..")
            || path.contains("//")) return missing();
        try {
            InputStream body = assets.open(path.substring(1), AssetManager.ACCESS_STREAMING);
            Map<String, String> headers = new HashMap<>();
            headers.put("Content-Security-Policy", POLICY);
            headers.put("X-Content-Type-Options", "nosniff");
            headers.put("Referrer-Policy", "no-referrer");
            headers.put("Cache-Control", "no-store");
            String type = mime(path);
            String encoding = type.startsWith("text/") || type.equals("application/javascript")
                ? "UTF-8" : null;
            return new WebResourceResponse(type, encoding, 200, "OK", headers, body);
        } catch (IOException e) {
            return missing();
        }
    }
}
