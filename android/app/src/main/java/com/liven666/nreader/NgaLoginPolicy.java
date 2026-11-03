package com.liven666.nreader;

import java.net.URI;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Arrays;
import java.util.Map;
import java.util.Set;

final class NgaLoginPolicy {
    static final String LOGIN_URL = "https://bbs.nga.cn/nuke.php?__lib=login&__act=account&login";
    static final String[] FORUM_ORIGINS = { "https://bbs.nga.cn", "https://ngabbs.com", "https://nga.178.com" };
    static final String[] COOKIE_ORIGINS = { "https://bbs.nga.cn", "https://ngabbs.com", "https://www.ngabbs.com", "https://nga.178.com", "https://account.178.com" };
    private static final Set<String> LOGIN_HOSTS = new HashSet<>(Arrays.asList("bbs.nga.cn", "ngabbs.com", "www.ngabbs.com", "nga.178.com", "account.178.com"));

    static boolean isTrustedLoginUrl(String rawUrl) {
        try {
            URI url = new URI(rawUrl);
            return "https".equalsIgnoreCase(url.getScheme()) && url.getUserInfo() == null
                && (url.getPort() == -1 || url.getPort() == 443)
                && url.getHost() != null && LOGIN_HOSTS.contains(url.getHost().toLowerCase(java.util.Locale.ROOT));
        } catch (Exception ignored) {
            return false;
        }
    }

    static boolean isValidCredentials(String uid, String cid) {
        return uid != null && uid.matches("[1-9][0-9]{0,19}") && cid != null && !cid.isEmpty() && cid.length() <= 4096
            && cid.chars().allMatch(character -> character > 32 && character < 127 && character != ';' && character != ',' && character != '"' && character != '\\');
    }

    static Map<String, String> parseCookies(String header) {
        Map<String, String> cookies = new HashMap<>();
        if (header == null) return cookies;
        for (String part : header.split(";")) {
            int separator = part.indexOf('=');
            if (separator <= 0) continue;
            String name = part.substring(0, separator).trim();
            String value = part.substring(separator + 1).trim();
            // Never combine conflicting path/domain credentials into a synthetic login pair.
            if ((name.equals("ngaPassportUid") || name.equals("ngaPassportCid"))
                && cookies.containsKey(name) && !cookies.get(name).equals(value)) return new HashMap<>();
            cookies.put(name, value);
        }
        return cookies;
    }
}
