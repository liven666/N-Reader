package com.liven666.nreader;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import okhttp3.CookieJar;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import org.json.JSONArray;
import org.json.JSONObject;

final class NgaSessionVerifier {
    // Verification must not inherit a different account from WebView's global CookieHandler.
    private static final OkHttpClient CLIENT = new OkHttpClient.Builder().cookieJar(CookieJar.NO_COOKIES)
        .followRedirects(false).followSslRedirects(false).callTimeout(15, TimeUnit.SECONDS).build();

    static void verify(String uid, String cid) throws Exception {
        if (!NgaLoginPolicy.isValidCredentials(uid, cid)) throw new IllegalArgumentException("Invalid credentials");
        Request request = new Request.Builder()
            .url("https://bbs.nga.cn/nuke.php?__lib=check_in&__act=get_stat&__output=11")
            .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
            .header("X-User-Agent", "Nga_Official").header("Referer", "https://bbs.nga.cn/")
            .header("Cookie", "ngaPassportUid=" + uid + "; ngaPassportCid=" + cid + "; guestJs=" + (System.currentTimeMillis() / 1000)).build();
        try (Response result = CLIENT.newCall(request).execute()) {
            if (result.code() != 200 || result.body() == null) throw new IllegalStateException("Login verification was rejected");
            String raw;
            try (InputStream input = result.body().byteStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] bytes = new byte[4096];
                int count;
                while ((count = input.read(bytes)) != -1) {
                    if (output.size() + count > 131072) throw new IllegalStateException("Unexpected login verification response");
                    output.write(bytes, 0, count);
                }
                raw = output.toString(StandardCharsets.UTF_8.name()).trim();
            }
            raw = raw.replaceFirst("^(?:window\\.|var\\s+)?script_muti_get_var_store=", "");
            if (raw.endsWith(";")) raw = raw.substring(0, raw.length() - 1);
            JSONObject response = new JSONObject(raw);
            if (response.has("error")) throw new IllegalStateException("Login credentials were rejected");
            Object data = response.opt("data");
            for (int index = 0; index < 2; index++) {
                Object record = data instanceof JSONArray ? ((JSONArray) data).opt(index)
                    : data instanceof JSONObject ? ((JSONObject) data).opt(String.valueOf(index)) : null;
                if (record instanceof JSONObject && uid.equals(((JSONObject) record).optString("uid"))) return;
            }
            throw new IllegalStateException("Login identity was not confirmed");
        }
    }
}
