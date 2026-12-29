package com.newerastudios.vikingraid;

import android.app.Activity;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.AcknowledgePurchaseResponseListener;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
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
 * One-time in-app products only (no subscriptions). The JS side asks for
 * product details, starts the purchase sheet, and restores owned products.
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
        JSObject o = new JSObject();
        o.put("status", status);
        if (productId != null) o.put("productId", productId);
        if (message != null) o.put("message", message);
        notifyListeners("purchaseUpdate", o);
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

    private void acknowledge(String token) {
        if (client == null || token == null) return;
        try {
            AcknowledgePurchaseParams params = AcknowledgePurchaseParams.newBuilder()
                    .setPurchaseToken(token)
                    .build();
            client.acknowledgePurchase(params, new AcknowledgePurchaseResponseListener() {
                @Override
                public void onAcknowledgePurchaseResponse(BillingResult result) {
                    // A failed acknowledgement is retried on the next restore.
                }
            });
        } catch (Exception e) {
            // Keep playing; the next restore retries the acknowledgement.
        }
    }

    private void handlePurchase(Purchase p) {
        List<String> products = p.getProducts();
        String pid = (products != null && !products.isEmpty()) ? products.get(0) : null;
        int state = p.getPurchaseState();
        if (state == Purchase.PurchaseState.PURCHASED) {
            if (!p.isAcknowledged()) acknowledge(p.getPurchaseToken());
            emitResult("purchased", pid, null);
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
                        JSONArray owned = new JSONArray();
                        JSONArray pending = new JSONArray();
                        if (purchases != null) {
                            for (Purchase p : purchases) {
                                List<String> prods = p.getProducts();
                                if (prods == null) continue;
                                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                                    if (!p.isAcknowledged()) acknowledge(p.getPurchaseToken());
                                    for (String id : prods) owned.put(id);
                                } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                                    for (String id : prods) pending.put(id);
                                }
                            }
                        }
                        JSObject o = new JSObject();
                        o.put("ok", true);
                        o.put("owned", owned);
                        o.put("pending", pending);
                        call.resolve(o);
                    }
                });
            }
        });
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
