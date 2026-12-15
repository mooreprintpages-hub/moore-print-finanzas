package mx.mooreprint.testapp;

import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebChromeClient;
import android.webkit.CookieManager;
import android.view.WindowInsets;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
 private static final String LOCAL="appassets.androidplatform.net";
 private static final String API=BuildEnvironment.API_HOST;
 private WebView web;
 private ReceiptShare receiptShare;private BackupFiles backupFiles;
 private boolean local(Uri u){return "https".equals(u.getScheme())&&LOCAL.equals(u.getHost())&&u.getPort()==-1&&u.getUserInfo()==null;}
 private boolean api(Uri u){return "https".equals(u.getScheme())&&API.equals(u.getHost())&&u.getPort()==-1&&u.getUserInfo()==null;}
 private boolean allowedPath(String path){
  if(path==null||!path.matches("/[a-zA-Z0-9_./-]*")||path.contains("..")||path.contains("//"))return false;
  if(path.startsWith("/shared/")||path.startsWith("/data/")||path.startsWith("/domain/")||path.startsWith("/config/"))return true;
  return path.startsWith("/admin/");
 }
 private WebResourceResponse reject(int code,String reason){
  return new WebResourceResponse("text/plain","UTF-8",code,reason,new HashMap<>(),new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
 }
 private WebResourceResponse asset(Uri uri){
  String path=uri.getEncodedPath();if(!allowedPath(path))return reject(403,"Forbidden");
  if(path.endsWith("/"))path+="index.html";
  String mime=path.endsWith(".html")?"text/html":path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":path.endsWith(".png")?"image/png":null;
  if(mime==null)return reject(403,"Forbidden");
  try{InputStream stream=getAssets().open("www"+path);Map<String,String> headers=new HashMap<>();
   headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");
   headers.put("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' https://"+API+"; img-src 'self' data:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'self'");
   return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,stream);
  }catch(IOException ex){return reject(404,"Not Found");}
 }
 @Override public void onCreate(Bundle state){super.onCreate(state);web=new WebView(this);android.widget.FrameLayout root=new android.widget.FrameLayout(this);root.setBackgroundColor(android.graphics.Color.rgb(21,21,21));root.addView(web,new android.widget.FrameLayout.LayoutParams(-1,-1));if(android.os.Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);getWindow().setStatusBarColor(android.graphics.Color.rgb(21,21,21));getWindow().setNavigationBarColor(android.graphics.Color.rgb(21,21,21));getWindow().setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);setContentView(root);receiptShare=new ReceiptShare(this);backupFiles=new BackupFiles(this);
  if(android.os.Build.VERSION.SDK_INT>=30){root.setOnApplyWindowInsetsListener((view,insets)->{android.graphics.Insets safe=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());view.setPadding(safe.left,safe.top,safe.right,safe.bottom);return WindowInsets.CONSUMED;});root.requestApplyInsets();}
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportMultipleWindows(false);s.setSaveFormData(false);s.setSafeBrowsingEnabled(true);s.setCacheMode(WebSettings.LOAD_NO_CACHE);
  WebView.setWebContentsDebuggingEnabled(false);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebChromeClient(new WebChromeClient());
  web.setWebViewClient(new WebViewClient(){
    @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){receiptShare.close();backupFiles.close();}
    @Override public void onPageFinished(WebView v,String url){Uri u=Uri.parse(url);if(local(u)&&"/admin/".equals(u.getPath())){receiptShare.connect(v,"https://"+LOCAL);backupFiles.connect(v,"https://"+LOCAL);}}

    @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !r.isForMainFrame()||!local(r.getUrl())||!allowedPath(r.getUrl().getEncodedPath());}
    @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){Uri u=r.getUrl();if(local(u))return asset(u);if(api(u)&&!r.isForMainFrame())return null;return reject(403,"Forbidden");}
  });
  web.loadUrl("https://"+LOCAL+"/admin/");
 }
 @Override protected void onActivityResult(int request,int result,android.content.Intent data){super.onActivityResult(request,result,data);if(backupFiles!=null)backupFiles.result(request,result,data);}
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){if(receiptShare!=null)receiptShare.close();if(backupFiles!=null)backupFiles.close();if(web!=null){web.stopLoading();web.destroy();web=null;}super.onDestroy();}
}
