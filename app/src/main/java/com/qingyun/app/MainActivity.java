package com.qingyun.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import com.google.zxing.integration.android.IntentIntegrator;
import com.google.zxing.integration.android.IntentResult;

public class MainActivity extends Activity {
    private WebView webView;
    private volatile String pendingPairingOffer;
    private boolean pageReady;
    private SecureTokenStore tokenStore;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        tokenStore = new SecureTokenStore(this);
        getWindow().setStatusBarColor(android.graphics.Color.rgb(243,242,237));
        getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        webView = new WebView(this);
        webView.setBackgroundColor(android.graphics.Color.rgb(243,242,237));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(true);
        webView.getSettings().setAllowContentAccess(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                pageReady = true;
                if (pendingPairingOffer != null) {
                    view.evaluateJavascript("window.onQingyunPairingScanResult && window.onQingyunPairingScanResult(true)", null);
                }
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new QingyunBridge(), "QingyunNative");
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
        handlePairingIntent(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handlePairingIntent(intent);
    }

    private void handlePairingIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri data = intent.getData();
        if (isPairingOffer(data)) {
            pendingPairingOffer = data.toString();
            notifyPairingReady();
        } else {
            runOnUiThread(() -> Toast.makeText(this, "这不是有效的 DSH 配对二维码", Toast.LENGTH_LONG).show());
        }
    }

    private boolean isPairingOffer(Uri uri) {
        if (uri == null || !"dsh-mobile".equals(uri.getScheme()) || !"pair".equals(uri.getHost())) return false;
        String fragment = uri.getFragment();
        if (fragment == null) return false;
        for (String item : fragment.split("&")) {
            if (item.startsWith("offer=") && item.length() > 6) return true;
        }
        return false;
    }

    private void notifyPairingReady() {
        if (webView == null || !pageReady) return;
        runOnUiThread(() -> webView.evaluateJavascript(
            "window.onQingyunPairingScanResult && window.onQingyunPairingScanResult(true)", null));
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        IntentResult result = IntentIntegrator.parseActivityResult(requestCode, resultCode, data);
        if (result != null) {
            if (result.getContents() == null) {
                runOnUiThread(() -> Toast.makeText(this, "已取消扫码", Toast.LENGTH_SHORT).show());
            } else {
                Uri scanned = Uri.parse(result.getContents());
                if (isPairingOffer(scanned)) {
                    pendingPairingOffer = scanned.toString();
                    notifyPairingReady();
                    runOnUiThread(() -> Toast.makeText(this, "已识别 DSH 配对二维码", Toast.LENGTH_SHORT).show());
                } else {
                    runOnUiThread(() -> Toast.makeText(this, "二维码格式不正确，请扫描 DSH Mobile 配对二维码", Toast.LENGTH_LONG).show());
                }
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private class QingyunBridge {
        @JavascriptInterface public void startPairingScan() {
            runOnUiThread(() -> new IntentIntegrator(MainActivity.this)
                .setDesiredBarcodeFormats(IntentIntegrator.QR_CODE)
                .setPrompt("扫描 DSH Desktop 中的配对二维码")
                .setBeepEnabled(false)
                .setOrientationLocked(false)
                .initiateScan());
        }

        @JavascriptInterface public String loadDeviceToken() {
            return tokenStore == null ? "" : tokenStore.load();
        }

        @JavascriptInterface public boolean saveDeviceToken(String token) {
            return tokenStore != null && tokenStore.save(token);
        }

        @JavascriptInterface public void clearDeviceToken() {
            if (tokenStore != null) tokenStore.clear();
        }

        /** The offer is consumed once and is never written to logs or persistent storage. */
        @JavascriptInterface public synchronized String consumePendingPairingOffer() {
            String offer = pendingPairingOffer;
            pendingPairingOffer = null;
            return offer == null ? "" : offer;
        }

        @JavascriptInterface public void showConnectionGuide() {
            runOnUiThread(() -> new android.app.AlertDialog.Builder(MainActivity.this)
                .setTitle("连接 DSH")
                .setMessage("请在 DSH Desktop 的「设置 → 插件 → DSH Mobile」中生成配对二维码，再回到这里扫码。\n\n青云目前已能识别配对二维码，后续正在接入加密握手和真实会话。扫码成功不代表已经连接。\n\n安全提示：不要把配对二维码、设备令牌或密钥发给任何人。")
                .setPositiveButton("开始扫码", (dialog, which) -> startPairingScan())
                .setNegativeButton("取消", null).show());
        }

        @JavascriptInterface public void notify(String message) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, message, Toast.LENGTH_SHORT).show());
        }
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }
}
