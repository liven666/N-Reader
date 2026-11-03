package com.liven666.nreader;

import static org.junit.Assert.*;
import java.util.Map;
import org.junit.Test;

public class NgaLoginPolicyTest {
    @Test public void onlyTrustedHttpsOriginsCanHostLogin() {
        assertTrue(NgaLoginPolicy.isTrustedLoginUrl(NgaLoginPolicy.LOGIN_URL));
        assertTrue(NgaLoginPolicy.isTrustedLoginUrl("https://account.178.com/login"));
        for (String url : new String[] { "http://bbs.nga.cn/", "https://bbs.nga.cn.evil.test/", "https://evil.test/?next=bbs.nga.cn",
            "https://bbs.nga.cn@evil.test/", "https://person@bbs.nga.cn/", "https://bbs.nga.cn:8443/", "javascript:alert(1)", "file:///login", "intent://login" }) {
            assertFalse(url, NgaLoginPolicy.isTrustedLoginUrl(url));
        }
    }

    @Test public void cookiesKeepEqualsAndDoNotDependOnOrder() {
        Map<String, String> cookies = NgaLoginPolicy.parseCookies("guestJs=1; ngaPassportCid=abc==; ngaPassportUid=123");
        assertEquals("abc==", cookies.get("ngaPassportCid"));
        assertEquals("123", cookies.get("ngaPassportUid"));
        assertTrue(NgaLoginPolicy.isValidCredentials(cookies.get("ngaPassportUid"), cookies.get("ngaPassportCid")));
    }

    @Test public void conflictingCookiePairsAreNotCombined() {
        assertTrue(NgaLoginPolicy.parseCookies("ngaPassportUid=123; ngaPassportUid=456; ngaPassportCid=token").isEmpty());
        assertTrue(NgaLoginPolicy.parseCookies("ngaPassportUid=123; ngaPassportCid=one; ngaPassportCid=two").isEmpty());
        assertEquals("123", NgaLoginPolicy.parseCookies("guest=one; guest=two; ngaPassportUid=123").get("ngaPassportUid"));
        assertTrue(NgaLoginPolicy.parseCookies(null).isEmpty());
    }

    @Test public void malformedOrInjectedCredentialsAreRejected() {
        for (String uid : new String[] { "", "0", "-1", "123; test=x", "user", "123\r\n" }) assertFalse(NgaLoginPolicy.isValidCredentials(uid, "token"));
        for (String cid : new String[] { "", "token; other=x", "token\r\nX-Header:x", "a b", "\"token\"" }) assertFalse(NgaLoginPolicy.isValidCredentials("123", cid));
        assertFalse(NgaLoginPolicy.isValidCredentials("123", null));
    }
}
