package com.newerastudios.vikingraid;

import android.app.Activity;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.ConsumeResponseListener;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.ProductDetailsResponseListener;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesResponseListener;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Google Play Billing bridge for Viking Raid.
 *
 * Consumable in-app products only (no subscriptions). Each finished purchase
 * is consumed right away so it can be bought again; JS turns each consumed
 * purchase into 24 hours of boosted yields. The JS side asks for product
 * details, starts the purchase sheet, and restores unclaimed purchases.
 * Purchase results arrive through the "purchaseUpdate" event.
 */
@CapacitorPlugin(name = "PlayBilling")
public class PlayBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private BillingClient client;
    private boolean connecting = false;
    private int lastCode = 0;
    private final List<Ready> waiters = new ArrayList<>();

    private interface Ready {
        void run(boolean ok);
    }

    private interface ProductDone {
        void run(ProductDetails pd, int code);
    }

    private static String codeText(int code) {
        switch (code) {
            case BillingClient.BillingResponseCode.OK:
                return "OK";
            case BillingClient.BillingResponseCode.USER_CANCELED:
                return "Purchase cancelled.";
            case BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE:
                return "Google Play is not available right now. Try again in a moment.";
            case BillingClient.BillingResponseCode.BILLING_UNAVAILABLE:
                return "In-app purchases are not available on this device or Google account.";
            case BillingClient.BillingResponseCode.ITEM_UNAVAILABLE:
                return "This item is not for sale yet.";
            case BillingClient.BillingResponseCode.DEVELOPER_ERROR:
                return "Google Play rejected the request (store setup error).";
            case BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED:
                return "This item is already owned.";
            case BillingClient.BillingResponseCode.ITEM_NOT_OWNED:
                return "This item is not owned.";
            case BillingClient.BillingResponseCode.NETWORK_ERROR:
                return "No connection to Google Play. Check your internet and try again.";
            case BillingClient.BillingResponseCode.SERVICE_TIMEOUT:
                return "Google Play timed out. Try again.";
            case BillingClient.BillingResponseCode.SERVICE_DISCONNECTED:
                return "Google Play is not connected. Try again.";
            case BillingClient.BillingResponseCode.FEATURE_NOT_SUPPORTED:
                return "Google Play Billing is not supported on this device.";
            default:
                return "Google Play error (" + code + ").";
        }
    }

    private static JSObject errorObj(int code, String message) {
        JSObject o = new JSObject();
        o.put("ok", false);
        o.put("code", code);
        o.put("message", (message != null && !message.isEmpty()) ? message : codeText(code));
        return o;
    }

    private void emitResult(String status, String productId, String message) {
        emitResult(status, productId, message, null);
    }

    private void emitResult(String status, String productId, String message, String purchaseId) {
        JSObject o = new JSObject();
        o.put("status", status);
        if (productId != null) o.put("productId", productId);
        if (message != null) o.put("message", message);
        if (purchaseId != null && !purchaseId.isEmpty()) o.put("purchaseId", purchaseId);
        notifyListeners("purchaseUpdate", o);
    }

    static String purchaseIdOf(String orderId, String purchaseToken) {
        if (orderId != null && !orderId.isEmpty()) return orderId;
        if (purchaseToken != null && !purchaseToken.isEmpty()) return purchaseToken;
        return "";
    }

    private static String purchaseIdOf(Purchase p) {
        return purchaseIdOf(p.getOrderId(), p.getPurchaseToken());
    }

    private void buildClient() {
        if (client != null) return;
        PendingPurchasesParams pending = PendingPurchasesParams.newBuilder()
                .enableOneTimeProducts()
                .build();
        client = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(pending)
                .build();
    }

    private void ensureConnected(final Ready ready) {
        buildClient();
        if (client.isReady()) {
            ready.run(true);
            return;
        }
        waiters.add(ready);
        if (connecting) return;
        connecting = true;
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                connecting = false;
                boolean ok = result.getResponseCode() == BillingClient.BillingResponseCode.OK;
                lastCode = result.getResponseCode();
                List<Ready> copy = new ArrayList<>(waiters);
                waiters.clear();
                for (Ready r : copy) r.run(ok);
            }

            @Override
            public void onBillingServiceDisconnected() {
                connecting = false;
                // The next call starts a fresh connection.
            }
        });
    }

    private void queryProduct(final String productId, final ProductDone done) {
        if (client == null || !client.isReady()) {
            done.run(null, BillingClient.BillingResponseCode.SERVICE_DISCONNECTED);
            return;
        }
        QueryProductDetailsParams.Product prod = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(productId)
                .setProductType(BillingClient.ProductType.INAPP)
                .build();
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(prod))
                .build();
        client.queryProductDetailsAsync(params, new ProductDetailsResponseListener() {
            @Override
            public void onProductDetailsResponse(BillingResult result, List<ProductDetails> list) {
                int code = result.getResponseCode();
                if (code != BillingClient.BillingResponseCode.OK) {
                    done.run(null, code);
                    return;
                }
                if (list != null) {
                    for (ProductDetails pd : list) {
                        if (productId.equals(pd.getProductId())) {
                            done.run(pd, code);
                            return;
                        }
                    }
                }
                done.run(null, BillingClient.BillingResponseCode.ITEM_UNAVAILABLE);
            }
        });
    }

    // Consume a finished purchase so it can be bought again. Only report
    // "purchased" once Google Play confirms the consume (the JS side then
    // adds 24h). A failed consume stays unconsumed; the next restore retries.
    private void consumeAndEmit(final Purchase p) {
        List<String> products = p.getProducts();
        final String pid = (products != null && !products.isEmpty()) ? products.get(0) : null;
        final String purchaseId = purchaseIdOf(p);
        try {
            ConsumeParams params = ConsumeParams.newBuilder()
                    .setPurchaseToken(p.getPurchaseToken())
                    .build();
            client.consumeAsync(params, new ConsumeResponseListener() {
                @Override
                public void onConsumeResponse(BillingResult result, String purchaseToken) {
                    if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                        emitResult("purchased", pid, null, purchaseId);
                    } else {
                        emitResult("error", pid, "Google Play could not finish the purchase. Tap Restore Purchase.");
                    }
                }
            });
        } catch (Exception e) {
            emitResult("error", pid, "Could not finish the purchase. Tap Restore Purchase.");
        }
    }

    private void handlePurchase(Purchase p) {
        List<String> products = p.getProducts();
        String pid = (products != null && !products.isEmpty()) ? products.get(0) : null;
        int state = p.getPurchaseState();
        if (state == Purchase.PurchaseState.PURCHASED) {
            consumeAndEmit(p);
        } else if (state == Purchase.PurchaseState.PENDING) {
            emitResult("pending", pid, null);
        } else {
            emitResult("error", pid, "The purchase was not completed.");
        }
    }

    @Override
    public void onPurchasesUpdated(BillingResult billingResult, List<Purchase> purchases) {
        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) handlePurchase(p);
        } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            emitResult("cancelled", null, null);
        } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            // Owned on another device: JS calls restore to confirm and unlock.
            emitResult("owned", null, null);
        } else {
            emitResult("error", null, codeText(code));
        }
    }

    @PluginMethod
    public void getProduct(final PluginCall call) {
        final String productId = call.getString("productId");
        if (productId == null || productId.isEmpty()) {
            call.reject("Missing productId");
            return;
        }
        ensureConnected(new Ready() {
            @Override
            public void run(boolean ok) {
                if (!ok) {
                    call.resolve(errorObj(lastCode, null));
                    return;
                }
                queryProduct(productId, new ProductDone() {
                    @Override
                    public void run(ProductDetails pd, int code) {
                        if (pd == null) {
                            call.resolve(errorObj(code, null));
                            return;
                        }
                        JSObject o = new JSObject();
                        o.put("ok", true);
                        o.put("productId", pd.getProductId());
                        String name = pd.getName();
                        o.put("title", (name != null && !name.isEmpty()) ? name : pd.getTitle());
                        o.put("description", pd.getDescription());
                        ProductDetails.OneTimePurchaseOfferDetails offer = pd.getOneTimePurchaseOfferDetails();
                        if (offer != null) {
                            o.put("price", offer.getFormattedPrice());
                            o.put("priceMicros", offer.getPriceAmountMicros());
                            o.put("currency", offer.getPriceCurrencyCode());
                        }
                        call.resolve(o);
                    }
                });
            }
        });
    }

    @PluginMethod
    public void buy(final PluginCall call) {
        final String productId = call.getString("productId");
        if (productId == null || productId.isEmpty()) {
            call.reject("Missing productId");
            return;
        }
        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("No active screen");
            return;
        }
        ensureConnected(new Ready() {
            @Override
            public void run(boolean ok) {
                if (!ok) {
                    call.resolve(errorObj(lastCode, null));
                    return;
                }
                queryProduct(productId, new ProductDone() {
                    @Override
                    public void run(ProductDetails pd, int code) {
                        if (pd == null) {
                            call.resolve(errorObj(code, null));
                            return;
                        }
                        BillingFlowParams.ProductDetailsParams pdp = BillingFlowParams.ProductDetailsParams.newBuilder()
                                .setProductDetails(pd)
                                .build();
                        final BillingFlowParams flow = BillingFlowParams.newBuilder()
                                .setProductDetailsParamsList(Collections.singletonList(pdp))
                                .build();
                        final BillingResult[] launched = new BillingResult[1];
                        activity.runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                launched[0] = client.launchBillingFlow(activity, flow);
                            }
                        });
                        int flowCode = launched[0] == null
                                ? BillingClient.BillingResponseCode.ERROR
                                : launched[0].getResponseCode();
                        if (flowCode == BillingClient.BillingResponseCode.OK) {
                            JSObject o = new JSObject();
                            o.put("ok", true);
                            o.put("started", true);
                            call.resolve(o);
                        } else {
                            call.resolve(errorObj(flowCode, null));
                        }
                    }
                });
            }
        });
    }

    @PluginMethod
    public void restore(final PluginCall call) {
        ensureConnected(new Ready() {
            @Override
            public void run(boolean ok) {
                if (!ok) {
                    call.resolve(errorObj(lastCode, null));
                    return;
                }
                QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                        .setProductType(BillingClient.ProductType.INAPP)
                        .build();
                client.queryPurchasesAsync(params, new PurchasesResponseListener() {
                    @Override
                    public void onQueryPurchasesResponse(BillingResult result, List<Purchase> purchases) {
                        int code = result.getResponseCode();
                        if (code != BillingClient.BillingResponseCode.OK) {
                            call.resolve(errorObj(code, null));
                            return;
                        }
                        final JSONArray credits = new JSONArray();
                        final JSONArray pending = new JSONArray();
                        final List<Purchase> toConsume = new ArrayList<>();
                        if (purchases != null) {
                            for (Purchase p : purchases) {
                                List<String> prods = p.getProducts();
                                if (prods == null) continue;
                                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                                    toConsume.add(p);
                                } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                                    for (String id : prods) pending.put(id);
                                }
                            }
                        }
                        if (toConsume.isEmpty()) {
                            finishRestore(call, credits, pending);
                            return;
                        }
                        final int[] left = { toConsume.size() };
                        for (final Purchase p : toConsume) {
                            try {
                                ConsumeParams cp = ConsumeParams.newBuilder()
                                        .setPurchaseToken(p.getPurchaseToken())
                                        .build();
                                client.consumeAsync(cp, new ConsumeResponseListener() {
                                    @Override
                                    public void onConsumeResponse(BillingResult r, String token) {
                                        if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                                            List<String> prods = p.getProducts();
                                            if (prods != null) {
                                                for (String id : prods) credits.put(id);
                                            }
                                        }
                                        left[0]--;
                                        if (left[0] <= 0) finishRestore(call, credits, pending);
                                    }
                                });
                            } catch (Exception e) {
                                left[0]--;
                                if (left[0] <= 0) finishRestore(call, credits, pending);
                            }
                        }
                    }
                });
            }
        });
    }

    private static void finishRestore(PluginCall call, JSONArray credits, JSONArray pending) {
        JSObject o = new JSObject();
        o.put("ok", true);
        o.put("credits", credits);
        o.put("pending", pending);
        call.resolve(o);
    }

    @Override
    protected void handleOnDestroy() {
        waiters.clear();
        connecting = false;
        if (client != null) {
            try { client.endConnection(); } catch (Exception e) {}
            client = null;
        }
        super.handleOnDestroy();
    }
}
