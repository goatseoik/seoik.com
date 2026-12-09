package com.seoik.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.*;
import android.widget.Toast;

public class MainActivity extends Activity {
  private static final String HOME = BuildConfig.HOME_URL;
  private static final int FILE_REQ = 7;
  private WebView web;
  private ValueCallback<Uri[]> fileCb;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setAllowFileAccess(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setUserAgentString(s.getUserAgentString() + " SeoikApp/1.0");
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl(); String h = u.getHost() == null ? "" : u.getHost();
        if (h.endsWith("github.io") || h.endsWith("googleapis.com") || h.endsWith("workers.dev") || h.endsWith("firebaseapp.com") || h.endsWith("google.com")) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {}
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (fileCb != null) fileCb.onReceiveValue(null);
        fileCb = cb;
        try { startActivityForResult(p.createIntent(), FILE_REQ); }
        catch (Exception e) { fileCb = null; return false; }
        return true;
      }
    });
    web.setDownloadListener((url, ua, cd, mime, len) -> {
      try {
        if (url.startsWith("http")) {
          DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
          req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
          req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, URLUtil.guessFileName(url, cd, mime));
          ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(req);
          Toast.makeText(this, "다운로드 시작", Toast.LENGTH_SHORT).show();
        } else {
          Toast.makeText(this, "PDF 저장은 브라우저에서 해 주세요", Toast.LENGTH_LONG).show();
        }
      } catch (Exception e) {}
    });
    if (b != null) web.restoreState(b); else web.loadUrl(HOME);
  }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    if (req == FILE_REQ && fileCb != null) {
      fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
      fileCb = null;
    } else super.onActivityResult(req, res, data);
  }
  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }
  /* 뒤로가기: 페이지 안의 처리(팝업 닫기·한 단계 뒤로)를 먼저 하고, 할 게 없으면 앱 종료 */
  @Override public void onBackPressed() {
    web.evaluateJavascript("(function(){try{return !!(window.__seoikBack && window.__seoikBack());}catch(e){return false;}})()", v -> {
      if ("true".equals(v)) return;
      if (web.canGoBack()) web.goBack(); else finish();
    });
  }
}
