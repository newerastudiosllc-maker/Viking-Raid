package com.newerastudios.vikingraid;

import org.junit.Test;

import static org.junit.Assert.assertEquals;

public class PlayBillingPluginTest {
    @Test
    public void purchaseIdPrefersOrderId() {
        assertEquals("GPA.1234-5678", PlayBillingPlugin.purchaseIdOf("GPA.1234-5678", "token-abc"));
    }

    @Test
    public void purchaseIdFallsBackToToken() {
        assertEquals("token-abc", PlayBillingPlugin.purchaseIdOf(null, "token-abc"));
        assertEquals("token-abc", PlayBillingPlugin.purchaseIdOf("", "token-abc"));
    }

    @Test
    public void purchaseIdIsEmptyWhenMissing() {
        assertEquals("", PlayBillingPlugin.purchaseIdOf(null, null));
        assertEquals("", PlayBillingPlugin.purchaseIdOf("", ""));
    }
}
