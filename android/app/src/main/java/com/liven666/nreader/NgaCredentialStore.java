package com.liven666.nreader;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class NgaCredentialStore {
    private static final String KEY_ALIAS = "com.liven666.nreader.nga.credentials.v1";
    private final SharedPreferences preferences;

    NgaCredentialStore(Context context) {
        preferences = context.getSharedPreferences("nga_credentials", Context.MODE_PRIVATE);
    }

    JSObject read() throws Exception {
        String encrypted = preferences.getString("session", null);
        if (encrypted == null) return emptySession();
        String[] parts = encrypted.split(":", -1);
        if (parts.length != 2) throw new IllegalStateException("Invalid encrypted session");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        JSONObject decoded = new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8));
        String uid = decoded.optString("uid");
        String cid = decoded.optString("cid");
        if (!NgaLoginPolicy.isValidCredentials(uid, cid)) throw new IllegalStateException("Invalid stored session");
        return session(uid, cid, decoded.optBoolean("verified"));
    }

    JSObject save(String uid, String cid, boolean verified) throws Exception {
        if (!NgaLoginPolicy.isValidCredentials(uid, cid)) throw new IllegalArgumentException("Invalid credentials");
        JSObject value = session(uid, cid, verified);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        String encrypted = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":"
            + Base64.encodeToString(cipher.doFinal(value.toString().getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        if (!preferences.edit().putString("session", encrypted).commit()) throw new IllegalStateException("Session could not be saved");
        return value;
    }

    void clear() {
        if (!preferences.edit().clear().commit()) throw new IllegalStateException("Session could not be cleared");
    }

    private SecretKey key() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(KEY_ALIAS)) return (SecretKey) keyStore.getKey(KEY_ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    static JSObject emptySession() {
        return session("", "", false);
    }

    private static JSObject session(String uid, String cid, boolean verified) {
        JSObject session = new JSObject();
        session.put("uid", uid);
        session.put("cid", cid);
        session.put("verified", verified);
        return session;
    }
}
