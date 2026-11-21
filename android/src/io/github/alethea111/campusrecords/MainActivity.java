package io.github.alethea111.campusrecords;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.webkit.*;
import android.net.Uri;
import android.graphics.Color;
import org.json.*;
import java.util.concurrent.*;

public class MainActivity extends Activity {
 WebView web;android.widget.FrameLayout container; final ExecutorService worker=Executors.newSingleThreadExecutor(); Api api;CredentialVault vault;ViewCache cache;
 volatile JSONObject credits=new JSONObject(); volatile int generation=0;
 @Override public void onCreate(Bundle b){super.onCreate(b);api=AppRuntime.get(this);cache=new ViewCache(this);if(api.valid())try{cache.profile(api);}catch(Exception ignored){}vault=new CredentialVault(this);getWindow().setStatusBarColor(Color.rgb(247,248,244));getWindow().setNavigationBarColor(Color.rgb(247,248,244));
  container=new android.widget.FrameLayout(this);container.setBackgroundColor(Color.rgb(247,248,244));
  container.setOnApplyWindowInsetsListener((v,insets)->{if(android.os.Build.VERSION.SDK_INT>=30){android.graphics.Insets safe=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());v.setPadding(safe.left,safe.top,safe.right,safe.bottom);return android.view.WindowInsets.CONSUMED;}v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets.consumeSystemWindowInsets();});
  web=new WebView(this);container.addView(web,new android.widget.FrameLayout.LayoutParams(-1,-1));setContentView(container);container.requestApplyInsets();WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setSaveFormData(false);web.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);s.setAllowFileAccess(true);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setCacheMode(WebSettings.LOAD_NO_CACHE);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  web.setWebChromeClient(new WebChromeClient(){@Override public boolean onJsConfirm(WebView v,String url,String message,JsResult result){new android.app.AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("确认",(d,w)->result.confirm()).setNegativeButton("取消",(d,w)->result.cancel()).setOnCancelListener(d->result.cancel()).show();return true;}@Override public boolean onConsoleMessage(ConsoleMessage m){if(m.messageLevel()==ConsoleMessage.MessageLevel.ERROR)android.util.Log.e("DreamQuery","JS_ERROR_LINE_"+m.lineNumber());return true;}});
  web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !r.getUrl().toString().equals("file:///android_asset/index.html");}});
  web.addJavascriptInterface(new Bridge(),"AndroidQuery");web.loadUrl("file:///android_asset/index.html");
 }
 public class Bridge {
  @JavascriptInterface public void backgroundSettings(){runOnUiThread(()->startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName()))));}
  @JavascriptInterface public void request(String id,String path,String body){if(!id.matches("[0-9]{1,12}"))return;if((path.equals("/api/activity-state")||path.equals("/api/activity-done"))){try{reply(id,dispatch(path,new JSONObject(body)),false);}catch(Exception e){reply(id,obj("error","本地活动记录保存失败，请重试。"),true);}return;}if(path.equals("/api/credits")&&api.valid()){reply(id,credits,false);return;}worker.execute(()->{try{reply(id,dispatch(path,new JSONObject(body)),false);}catch(Exception e){boolean expired=e instanceof Api.Failure&&((Api.Failure)e).expired;if(expired){AppRuntime.expire(MainActivity.this);generation++;}reply(id,obj("error",e instanceof Api.Failure?e.getMessage():"查询失败，请检查网络后重试。","login_required",expired),true);}});}
 }
 void reply(String id,JSONObject data,boolean error){runOnUiThread(()->{if(!isFinishing())web.evaluateJavascript("window.NativeReply("+JSONObject.quote(id)+","+data.toString()+","+error+")",null);});}
 JSONObject dispatch(String path,JSONObject body)throws Exception {
  Uri uri=Uri.parse("https://local"+path);String route=uri.getPath();
  if(route.equals("/api/session"))return obj("logged_in",api.valid(),"profile",api.profile,"cache",cache.read(),"csrf","android");
  if(route.equals("/api/credentials"))return vault.status();
  if(route.equals("/api/credentials/clear")){vault.clear();return obj("ok",true);}
  if(route.equals("/api/local/clear")){
   generation++;AppRuntime.expire(MainActivity.this);boolean activityCleared=AppRuntime.book.clear()&cache.clear();credits=new JSONObject();boolean loginCleared=vault.clear();CountDownLatch done=new CountDownLatch(1);
   runOnUiThread(()->{web.clearCache(true);web.clearHistory();WebStorage.getInstance().deleteAllData();WebViewDatabase db=WebViewDatabase.getInstance(this);db.clearFormData();db.clearHttpAuthUsernamePassword();CookieManager.getInstance().removeAllCookies(ok->{CookieManager.getInstance().flush();done.countDown();});});
   if(!done.await(10,TimeUnit.SECONDS))throw new Api.Failure("保存信息已删除，但网页缓存清理超时，请再点一次清除。",false);if(!loginCleared||!activityCleared)throw new Api.Failure("部分本地信息清理失败，请再点一次清除。",false);return obj("ok",true);
  }
  if(route.equals("/api/logout")){generation++;AppRuntime.expire(MainActivity.this);cache.pause();credits=new JSONObject();return obj("ok",true);}
  if(route.equals("/api/refresh-login")){JSONObject saved=vault.load();if(saved==null){if(api.valid())return obj("ok",true,"profile",api.profile);throw new Api.Failure("未保存账号密码，请先手动登录。",true);}return dispatch("/api/login",obj("account",saved.getString("account"),"use_saved",true,"remember",true,"auto_login",saved.optBoolean("auto_login")));}
  if(route.equals("/api/activity-state")||route.equals("/api/activity-done")){String owner=api.uid.isEmpty()?cache.read().optString("uid"):api.uid;if(owner.isEmpty())return obj("tasks",new JSONArray(),"done",new JSONObject());if(route.endsWith("-done")){String aid=body.optString("id");if(!aid.matches("[0-9]{1,30}"))throw new Exception();AppRuntime.book.done(owner,aid,body.optBoolean("done"));}return AppRuntime.book.snapshot(owner);}
  if(route.equals("/api/login")){
   String pass=body.optString("password"),account=body.optString("account");String warning="";
   try{if(body.optBoolean("use_saved")){JSONObject saved=vault.load();if(saved==null||!account.equals(saved.optString("account")))throw new Api.Failure("请重新输入密码。",false);pass=saved.getString("password");}
    if(WatchService.running)AppRuntime.expire(MainActivity.this);api.login(account,pass);AppRuntime.book.pause(api.uid,"已重新登录，请手动开启监测。");try{AppRuntime.saveSession(body.optBoolean("auto_login",true));vault.save(account,pass,body.optBoolean("remember",true),body.optBoolean("auto_login",true));}catch(Exception saveError){vault.clear();AppRuntime.session.clear();warning="登录成功，但未能安全保存密码。";}
   }catch(Exception e){if(body.optBoolean("automatic"))vault.pause();throw e;}finally{body.remove("password");pass=null;}
   cache.profile(api);generation++;credits=new JSONObject();return obj("ok",true,"profile",api.profile,"credential_warning",warning);
  }
  if(!api.valid())throw new Api.Failure("请先登录到梦空间。",true);
  if(route.equals("/api/activity-state"))return AppRuntime.book.snapshot(api.uid);
  if(route.equals("/api/activity-done")){String aid=body.optString("id");if(!aid.matches("[0-9]{1,30}"))throw new Exception();AppRuntime.book.done(api.uid,aid,body.optBoolean("done"));return AppRuntime.book.snapshot(api.uid);}
  if(route.equals("/api/signup")){String aid=body.optString("id");if(!aid.matches("[0-9]{1,30}"))throw new Exception();String owner=api.uid;JSONObject result=api.enroll(aid,()->api.valid());if(java.util.Arrays.asList("joined","submitted").contains(result.optString("state")))AppRuntime.book.watch(owner,aid,body.optString("name","活动 "+aid),false,result.getString("state"),result.optString("message"));return result;}
  if(route.equals("/api/watch/stop-all")){AppRuntime.book.pause(api.uid,"已手动停止监测。");stopService(new Intent(this,WatchService.class));return AppRuntime.book.snapshot(api.uid);}
  if(route.equals("/api/watch")){
   String aid=body.optString("id");if(!aid.matches("[0-9]{1,30}"))throw new Exception();
   if(!body.optBoolean("enabled")){JSONObject old=AppRuntime.book.row(api.uid,aid).optJSONObject("watch");AppRuntime.book.watch(api.uid,aid,old==null?aid:old.optString("name"),false,"paused","已手动停止监测。");return AppRuntime.book.snapshot(api.uid);}
   if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED){runOnUiThread(()->requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},71));throw new Api.Failure("请允许通知权限，然后再次点击监控名额。",false);}
   JSONArray tasks=AppRuntime.book.snapshot(api.uid).getJSONArray("tasks");int active=0;for(int i=0;i<tasks.length();i++)if(tasks.getJSONObject(i).optBoolean("enabled"))active++;if(active>=10&&!AppRuntime.book.enabled(api.uid,aid))throw new Api.Failure("最多同时监测 10 个活动，请先停止不需要的监测。",false);
   JSONObject detail=api.detail(aid);String action=detail.optString("action");if(!java.util.Arrays.asList("watch","signup","soon").contains(action))throw new Api.Failure("当前活动不适合自动报名，请先核对活动状态与资格。",false);
   AppRuntime.book.watch(api.uid,aid,detail.optString("name"),true,"watching","已开启，监测到空位后尝试自动报名。");
   runOnUiThread(()->{try{startForegroundService(new Intent(this,WatchService.class));}catch(Exception e){try{AppRuntime.book.pause(api.uid,"后台服务未能启动，请回到查询台重试。");}catch(Exception ignored){}}});return AppRuntime.book.snapshot(api.uid);
  }
  if(route.equals("/api/credits"))return credits;
  if(route.equals("/api/credits/refresh")){if(credits.optString("status").equals("running"))return obj("ok",true);int ticket=generation;Api current=api;JSONObject old=credits.optJSONObject("result");credits=obj("status","running","message","正在读取个人到账明细…","result",old);worker.execute(()->{try{JSONObject result=current.credits(message->{if(ticket==generation)credits=obj("status","running","message",message,"result",old);});if(ticket==generation){credits=obj("status","complete","message","到账明细读取完成","result",result);cache.put("credits",credits);}}catch(Exception e){if(ticket==generation)credits=obj("status","error","message",e instanceof Api.Failure?e.getMessage():"到账明细读取失败，请重试。","result",old);}});return obj("ok",true);}
  if(route.equals("/api/points")){JSONObject result=obj("accounts",api.points(),"at",System.currentTimeMillis()/1000.0);cache.put("points",result);return result;}
  if(route.equals("/api/activities")&&"0".equals(uri.getQueryParameter("mine")))return api.all(Integer.parseInt(uri.getQueryParameter("page")),uri.getQueryParameter("keyword")==null?"":uri.getQueryParameter("keyword"));
  if(route.equals("/api/registered")){
   JSONObject result=api.registeredActivities();
   cache.put("mine",result);
   return result;
  }
  if(route.equals("/api/detail")){String id=uri.getQueryParameter("id");if(id==null||!id.matches("[0-9]{1,30}"))throw new Exception();JSONObject item=api.detail(id);JSONObject saved=cache.read();JSONObject mine=saved.optJSONObject("mine");if(mine!=null&&api.uid.equals(saved.optString("uid"))){JSONArray rows=mine.optJSONArray("items");if(rows!=null)for(int i=0;i<rows.length();i++)if(id.equals(rows.getJSONObject(i).optString("id"))){rows.put(i,item);cache.put("mine",mine);break;}}return obj("item",item,"at",System.currentTimeMillis()/1000.0);}
  throw new Api.Failure("该查询暂不支持。",false);
 }
 static JSONObject obj(Object... pairs){JSONObject o=new JSONObject();try{for(int i=0;i<pairs.length;i+=2)o.put((String)pairs[i],pairs[i+1]==null?JSONObject.NULL:pairs[i+1]);}catch(Exception ignored){}return o;}
 @Override protected void onDestroy(){generation++;worker.shutdownNow();if(web!=null){web.removeJavascriptInterface("AndroidQuery");web.destroy();}super.onDestroy();}
 @Override public void onBackPressed(){web.evaluateJavascript("document.getElementById('detail').open",result->{if("true".equals(result))web.evaluateJavascript("document.getElementById('detail').close()",null);else new android.app.AlertDialog.Builder(this).setMessage("退出到梦空间查询台？").setPositiveButton("退出",(d,w)->finish()).setNegativeButton("继续使用",null).show();});}
}
