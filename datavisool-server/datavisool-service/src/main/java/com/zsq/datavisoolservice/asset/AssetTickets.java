/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolservice.asset;

import com.zsq.datavisoolservice.core.migration.SystemDatabase;
import com.zsq.datavisoolservice.global.AppException;
import com.zsq.datavisoolservice.util.JwtUtils;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import javax.crypto.SecretKey;
import java.time.Instant;
import java.util.Date;

/** Separate issuer/key from the application's bearer tokens. Never authenticates API writes. */
@Component
public class AssetTickets {
    private static final String PRIVATE = "dv_assets";
    private static final String PUBLISHED = "dv_release_";
    private final SecretKey key = Jwts.SIG.HS256.key().build();
    private final JdbcTemplate db;
    private final String users;

    public AssetTickets(JdbcTemplate db, SystemDatabase database) {
        this.db = db;
        this.users = AssetSource.AVATAR.table(database);
    }

    private static ServletRequestAttributes http() {
        return (ServletRequestAttributes) RequestContextHolder.currentRequestAttributes();
    }

    private static void send(HttpServletRequest request, HttpServletResponse response, String name,
                             String value, long seconds, String path) {
        ResponseCookie cookie = ResponseCookie.from(name, value).httpOnly(true).secure(request.isSecure())
                .sameSite("Lax").maxAge(Math.max(0, seconds)).path(path).build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        response.setHeader(HttpHeaders.CACHE_CONTROL, "private, no-store");
    }

    public static void clear(HttpServletRequest req, HttpServletResponse res) {
        send(req, res, PRIVATE, "", 0, "/static/");
    }

    public void login(long user, String token) {
        Claims original = JwtUtils.parseValidClaims(token);
        if (original == null) throw new AppException(401, "登录已过期");
        var until = original.getExpiration().toInstant();
        String value = Jwts.builder().issuer(PRIVATE).subject(Long.toString(user))
                .claim("auth", AssetKind.hash(token)).expiration(original.getExpiration()).signWith(key).compact();
        send(http().getRequest(), http().getResponse(), PRIVATE, value,
                until.getEpochSecond() - Instant.now().getEpochSecond(), "/static/");
    }

    public Long user() {
        Claims claims = read(PRIVATE);
        if (claims == null) return null;
        Long user = Long.valueOf(claims.getSubject());
        return db.queryForList("select id from " + users + """
                 where id=? and deleted=0 and not exists
                 (select 1 from auth_revoked_token where token_hash=?)
                """, Long.class, user, claims.get("auth", String.class)).isEmpty() ? null : user;
    }

    public boolean permitted(ReleaseAssets.Scope scope) {
        if (!scope.encrypted()) return true;
        Claims claims = read(PUBLISHED + scope.main());
        return claims != null && scope.ticketSubject().equals(claims.getSubject());
    }

    public void grant(ReleaseAssets.Scope scope) {
        if (!scope.encrypted()) return;
        Instant now = Instant.now();
        long deadline = Math.min(now.getEpochSecond() + 1800, scope.expiresAt());
        String name = PUBLISHED + scope.main();
        String value = Jwts.builder().issuer(name).subject(scope.ticketSubject())
                .expiration(Date.from(Instant.ofEpochSecond(deadline))).signWith(key).compact();
        send(http().getRequest(), http().getResponse(), name, value, deadline - now.getEpochSecond(), "/api/release/");
    }

    private Claims read(String name) {
        Cookie[] cookies = http().getRequest().getCookies();
        if (cookies == null) return null;
        for (Cookie cookie : cookies) {
            if (!name.equals(cookie.getName())) continue;
            try {
                return Jwts.parser().verifyWith(key).requireIssuer(name).build()
                        .parseSignedClaims(cookie.getValue()).getPayload();
            } catch (JwtException | IllegalArgumentException ignored) {
                return null;
            }
        }
        return null;
    }
}
