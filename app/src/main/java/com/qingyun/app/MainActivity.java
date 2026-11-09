package com.qingyun.app;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

public class MainActivity extends Activity {
    private WebView webView;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(android.graphics.Color.rgb(243,242,237));
        getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        webView = new WebView(this);
        webView.setBackgroundColor(android.graphics.Color.rgb(243,242,237));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(true);
        webView.getSettings().setAllowContentAccess(false);
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new QingyunBridge(), "QingyunNative");
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private class QingyunBridge {
        @JavascriptInterface public void showConnectionGuide() {
            runOnUiThread(() -> new android.app.AlertDialog.Builder(MainActivity.this)
                .setTitle("连接 DSH")
                .setMessage("当前版本已装入青云界面，但尚未完成 DSH Mobile 配对协议接入。\n\n请先在 Windows DSH Desktop 的插件页面安装并启用 dsh-mobile，然后打开「移动访问」并配置局域网访问。完成后请把 DSH Desktop 版本号和移动访问页面截图发给开发者，以便接入真实配对与会话 API。\n\n安全提示：不要把配对二维码、配对密钥或设备令牌发到聊天中。")
                .setPositiveButton("知道了", null).show());
        }
        @JavascriptInterface public void notify(String message) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, message, Toast.LENGTH_SHORT).show());
        }
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }
}
