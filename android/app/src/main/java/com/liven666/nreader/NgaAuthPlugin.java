package com.liven666.nreader;

import android.app.Activity;
import android.content.Intent;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.URI;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(name = "NgaAuth")
public class NgaAuthPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private String loginRequestId;

    @PluginMethod
    public void getSession(PluginCall call) {
        executor.execute(() -> {
            try { call.resolve(new NgaCredentialStore(getContext()).read()); }
            catch (Exception ignored) { call.reject(ReaderPreferencesPlugin.ui(getContext()).getString(R.string.nga_session_read_failed), "SESSION_READ_FAILED"); }
        });
    }

    @PluginMethod
    public void migrateCredentials(PluginCall call) {
        executor.execute(() -> {
            try {
                NgaCredentialStore store = new NgaCredentialStore(getContext());
                JSObject existing = store.read();
                call.resolve(!existing.getString("uid", "").isEmpty() ? existing
                    : store.save(call.getString("uid"), call.getString("cid"), call.getBoolean("verified", false)));
            } catch (Exception ignored) { call.reject(ReaderPreferencesPlugin.ui(getContext()).getString(R.string.nga_session_save_failed), "SESSION_SAVE_FAILED"); }
        });
    }

    @PluginMethod
    public void importCredentials(PluginCall call) {
        if (!begin(call)) return;
        verifyAndSave(call, call.getString("uid"), call.getString("cid"), false);
    }

    @PluginMethod
    public void login(PluginCall call) {
        if (!begin(call)) return;
        getActivity().runOnUiThread(() -> clearNgaCookies(() -> {
            try {
                loginRequestId = UUID.randomUUID().toString();
                Intent intent = new Intent(getActivity(), NgaLoginActivity.class);
                intent.putExtra("requestId", loginRequestId);
                startActivityForResult(call, intent, "loginResult");
            } catch (Exception ignored) {
                restorePreviousCookies(() -> {
                    busy.set(false);
                    call.reject(ReaderPreferencesPlugin.ui(getContext()).getString(R.string.nga_login_interrupted), "LOGIN_INTERRUPTED");
                });
            }
        }));
    }

    @ActivityCallback
    private void loginResult(PluginCall call, ActivityResult result) {
        if (call == null) { busy.set(false); return; }
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null) {
            restorePreviousCookies(() -> {
                busy.set(false);
                JSObject cancelled = new JSObject();
                cancelled.put("cancelled", true);
                call.resolve(cancelled);
            });
            return;
        }
        if (loginRequestId == null || !loginRequestId.equals(data.getStringExtra("requestId"))) {
            busy.set(false);
            call.reject(ReaderPreferencesPlugin.ui(getContext()).getString(R.string.nga_login_interrupted), "LOGIN_INTERRUPTED");
            return;
        }
        loginRequestId = null;
        verifyAndSave(call, data.getStringExtra("uid"), data.getStringExtra("cid"), true);
    }

    private void verifyAndSave(PluginCall call, String uid, String cid, boolean restoreOnFailure) {
        executor.execute(() -> {
            try {
                NgaSessionVerifier.verify(uid, cid);
                JSObject session = new NgaCredentialStore(getContext()).save(uid, cid, true);
                getActivity().runOnUiThread(() -> clearNgaCookies(() -> writeSessionCookies(session, () -> {
                    busy.set(false);
                    call.resolve(session);
                })));
            } catch (Exception ignored) {
                Runnable reject = () -> {
                    busy.set(false);
                    call.reject(ReaderPreferencesPlugin.ui(getContext()).getString(R.string.nga_login_verify_failed), "LOGIN_VERIFY_FAILED");
                };
                if (restoreOnFailure) restorePreviousCookies(reject); else reject.run();
            }
        });
    }

    @PluginMethod
    public void syncCookies(PluginCall call) {
        String uid = call.getString("uid");
        String cid = call.getString("cid");
        if (!NgaLoginPolicy.isValidCredentials(uid, cid)) { call.reject("Invalid credentials"); return; }
        getActivity().runOnUiThread(() -> {
            // An old page request must not reinsert its session while the user is logging into another account.
            if (busy.get()) { call.resolve(); return; }
            JSObject session = new JSObject();
            session.put("uid", uid);
            session.put("cid", cid);
            writeSessionCookies(session, call::resolve);
        });
    }

    @PluginMethod
    public void logout(PluginCall call) {
        if (!begin(call)) return;
        executor.execute(() -> {
            try {
                new NgaCredentialStore(getContext()).clear();
                getActivity().runOnUiThread(() -> clearNgaCookies(() -> {
                    busy.set(false);
                    call.resolve();
                }));
            } catch (Exception ignored) {
                busy.set(false);
                call.reject(ReaderPreferencesPlugin.ui(getContext()).getString(R.string.nga_logout_failed), "LOGOUT_FAILED");
            }
        });
    }

    private boolean begin(PluginCall call) {
        if (busy.compareAndSet(false, true)) return true;
        call.reject(ReaderPreferencesPlugin.ui(getContext()).getString(R.string.nga_login_busy), "AUTH_BUSY");
        return false;
    }

    private void restorePreviousCookies(Runnable done) {
        executor.execute(() -> {
            JSObject previous;
            try { previous = new NgaCredentialStore(getContext()).read(); }
            catch (Exception ignored) { previous = NgaCredentialStore.emptySession(); }
            final JSObject session = previous;
            getActivity().runOnUiThread(() -> clearNgaCookies(() -> writeSessionCookies(session, done)));
        });
    }

    private void writeSessionCookies(JSObject session, Runnable done) {
        String uid = session.getString("uid", "");
        String cid = session.getString("cid", "");
        if (!NgaLoginPolicy.isValidCredentials(uid, cid)) { done.run(); return; }
        CookieManager manager = CookieManager.getInstance();
        AtomicInteger remaining = new AtomicInteger(NgaLoginPolicy.FORUM_ORIGINS.length * 3);
        android.webkit.ValueCallback<Boolean> written = ignored -> {
            if (remaining.decrementAndGet() == 0) { manager.flush(); done.run(); }
        };
        for (String origin : NgaLoginPolicy.FORUM_ORIGINS) {
            manager.setCookie(origin, "ngaPassportUid=" + uid + "; Path=/; Secure", written);
            manager.setCookie(origin, "ngaPassportCid=" + cid + "; Path=/; Secure; HttpOnly", written);
            manager.setCookie(origin, "guestJs=" + (System.currentTimeMillis() / 1000) + "; Path=/; Secure", written);
        }
    }

    private void clearNgaCookies(Runnable done) {
        CookieManager manager = CookieManager.getInstance();
        manager.setAcceptCookie(true);
        List<String[]> deletions = new ArrayList<>();
        for (String origin : NgaLoginPolicy.COOKIE_ORIGINS) {
            WebStorage.getInstance().deleteOrigin(origin);
            String host = URI.create(origin).getHost();
            Set<String> domains = new HashSet<>();
            domains.add("");
            domains.add(host);
            domains.add("." + host);
            if (host.endsWith(".nga.cn")) domains.add(".nga.cn");
            if (host.endsWith(".178.com")) domains.add(".178.com");
            if (host.endsWith(".ngabbs.com")) domains.add(".ngabbs.com");
            Set<String> names = new HashSet<>(Arrays.asList("ngaPassportUid", "ngaPassportCid", "guestJs"));
            for (String path : new String[] { "/", "/nuke.php", "/nuke/" }) {
                Map<String, String> cookies = NgaLoginPolicy.parseCookies(manager.getCookie(origin + path));
                names.addAll(cookies.keySet());
            }
            for (String name : names) {
                if (!name.matches("[A-Za-z0-9_.-]+")) continue;
                for (String domain : domains) {
                    for (String path : new String[] { "/", "/nuke.php", "/nuke/" }) {
                        deletions.add(new String[] { origin, name + "=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=" + path
                            + "; Secure" + (domain.isEmpty() ? "" : "; Domain=" + domain) });
                    }
                }
            }
        }
        if (deletions.isEmpty()) { done.run(); return; }
        AtomicInteger remaining = new AtomicInteger(deletions.size());
        for (String[] deletion : deletions) manager.setCookie(deletion[0], deletion[1], ignored -> {
            if (remaining.decrementAndGet() == 0) { manager.flush(); done.run(); }
        });
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
    }
}
