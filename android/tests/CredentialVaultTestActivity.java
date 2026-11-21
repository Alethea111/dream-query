// Compiled ONLY into a separate emulator test app. No real account or network calls.
package io.github.alethea111.campusrecords;
import android.app.Activity;
import android.os.Bundle;
import android.content.SharedPreferences;
import java.security.KeyStore;
import org.json.*;
import android.webkit.*;
public class CredentialVaultTestActivity extends Activity {
 WebView web;
 static void check(boolean ok)throws Exception{if(!ok)throw new Exception("Credential assertion failed");}
 @Override public void onCreate(Bundle b){super.onCreate(b);try{
  EnrollmentTest.run(this);CredentialVault v=new CredentialVault(this);v.clear();
  check(!v.status().optBoolean("has_password"));
  v.save("TEST_ACCOUNT_ONLY","TEST_PASSWORD_ONLY",true,true);
  SharedPreferences p=getSharedPreferences("encrypted_credentials",MODE_PRIVATE);
  check(!p.getAll().toString().contains("TEST_ACCOUNT_ONLY")&&!p.getAll().toString().contains("TEST_PASSWORD_ONLY"));
  JSONObject status=v.status();check(status.optBoolean("auto_eligible")&&!status.has("password"));
  CredentialVault reopened=new CredentialVault(this);check(reopened.load().getString("password").equals("TEST_PASSWORD_ONLY"));
  reopened.pause();check(!reopened.status().optBoolean("auto_eligible")&&reopened.status().optBoolean("has_password"));
  reopened.save("TEST_ACCOUNT_ONLY","TEST_PASSWORD_ONLY",true,false);check(!reopened.status().optBoolean("auto_eligible"));
  reopened.save("TEST_ACCOUNT_ONLY","TEST_PASSWORD_ONLY",true,true);check(reopened.status().optBoolean("auto_eligible"));
  p.edit().putString("ciphertext","invalid ciphertext").commit();check(reopened.status().has("warning")&&!reopened.status().optBoolean("has_password"));
  reopened.save("TEST_ACCOUNT_ONLY","TEST_PASSWORD_ONLY",true,true);reopened.save("TEST_ACCOUNT_ONLY","TEST_PASSWORD_ONLY",false,false);check(reopened.load()==null&&p.getAll().isEmpty());
  KeyStore k=KeyStore.getInstance("AndroidKeyStore");k.load(null);check(!k.containsAlias("dream_query_credentials_v1"));
  android.util.Log.i("DreamVaultTest","CREDENTIAL_SELFTEST_OK: encrypted storage, instance reopen, metadata only, pause, options, tamper recovery, clear key");
  web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);web.addJavascriptInterface(new MockBridge(),"AndroidQuery");setContentView(web);
  web.setWebViewClient(new WebViewClient(){@Override public void onPageFinished(WebView w,String url){testFilter();}});
  web.loadUrl("file:///android_asset/index.html");
 }catch(Exception e){fail(e);}}
 void fail(Exception e){android.util.Log.e("DreamVaultTest","SELFTEST_FAILED",e);finish();}
 public class MockBridge {
  @JavascriptInterface public void completed(boolean ok){runOnUiThread(()->{if(!ok){fail(new Exception("Completion checkbox failed"));return;}android.util.Log.i("DreamVaultTest","COMPLETION_WEBVIEW_CLICK_OK");testService();});}
  @JavascriptInterface public void report(String value){runOnUiThread(()->{if("true".equals(value))android.util.Log.i("DreamVaultTest","LAYOUT_PAGING_WEBVIEW_OK: page numbers, compact four-account row, no unknown filter or nominal score");else{android.util.Log.e("DreamVaultTest","LAYOUT_PAGING_WEBVIEW_FAILED");finish();return;}testCompletion();});}
  @JavascriptInterface public void request(String id,String route,String body){JSONObject d=MainActivity.obj("logged_in",false,"has_password",false,"remember",true,"auto_login",true,"auto_eligible",false);if(route.equals("/api/activity-done")){try{JSONObject b=new JSONObject(body);d=MainActivity.obj("tasks",new JSONArray(),"done",new JSONObject().put(b.getString("id"),b.getBoolean("done")));}catch(Exception ignored){}}final JSONObject reply=d;runOnUiThread(()->web.evaluateJavascript("window.NativeReply("+JSONObject.quote(id)+","+reply+",false)",null));}
 }
 void testFilter(){web.evaluateJavascript("(function(){collections.mine={items:[{id:'1',name:'已发分测试',state:'ended'},{id:'2',name:'未查到测试',state:'ended'}],page:1,more:false,busy:false};creditState={status:'complete',result:{complete:true,receipts:[{activity_id:'1',kind:'credit',amount:'1.00'}]}};render();document.querySelector('[data-credit-filter=issued]').click();var issued=document.getElementById('result-count').textContent.includes('显示 1 项')&&document.getElementById('activity-list').textContent.includes('已发分测试')&&!document.getElementById('activity-list').textContent.includes('未查到测试');document.querySelector('[data-credit-filter=pending]').click();var pending=document.getElementById('result-count').textContent.includes('显示 1 项')&&document.getElementById('activity-list').textContent.includes('未查到测试');document.querySelector('[data-credit-filter=all]').click();return issued&&pending&&document.getElementById('result-count').textContent.includes('显示 2 项');})()",value->{try{check("true".equals(value));android.util.Log.i("DreamVaultTest","FILTER_WEBVIEW_CLICK_OK: issued, pending, all");testPagingLayout();}catch(Exception e){fail(e);}});}
 void testPagingLayout(){web.evaluateJavascript("(function(){try{filter='all';creditFilter='all';collections.mine={items:Array.from({length:21},(_,i)=>({id:String(i+1),name:'分页测试'+(i+1),state:'ended'})),page:2,more:false,busy:false};creditState={status:'complete',result:{categories:[],receipts:[],complete:true}};render();var noUnknown=!document.querySelector('[data-credit-filter=unknown]'),noScore=!document.getElementById('activity-list').textContent.includes('活动详情分值');document.querySelector('[data-page=\\\"2\\\"]').click();var second=collections.mine.viewPage===2&&document.getElementById('result-count').textContent.includes('显示 10 项');document.querySelector('[data-page=\\\"3\\\"]').click();var third=collections.mine.viewPage===3&&document.getElementById('result-count').textContent.includes('显示 1 项');document.getElementById('login-view').hidden=true;document.getElementById('workspace').hidden=false;document.getElementById('points-section').hidden=false;document.getElementById('activity-section').hidden=true;points=[{label:'积分',value:'13.50'},{label:'诚信',value:'100'},{label:'称号',value:'1'},{label:'证书',value:'0'}];tab='points';render();var cards=Array.from(document.querySelectorAll('#accounts .account-card')),r=cards.map(c=>c.getBoundingClientRect());var row=cards.length===4&&r.every(x=>Math.abs(x.top-r[0].top)<1)&&document.getElementById('accounts').getBoundingClientRect().height<130;AndroidQuery.report(String(noUnknown&&noScore&&second&&third&&row));}catch(e){AndroidQuery.report('false');}})()",null);}

 void testService(){try{
  EnrollmentTest.Fake fake=new EnrollmentTest.Fake();fake.raw=EnrollmentTest.detail(0,false);AppRuntime.api=fake;AppRuntime.book=new ActivityBook(this);AppRuntime.book.clear();AppRuntime.session=new CredentialVault(this,"encrypted_session","dream_query_session_v1","session.v1");AppRuntime.book.watch(fake.uid,"42","离线服务测试",true,"watching","测试");
  startForegroundService(new android.content.Intent(this,WatchService.class));
  new android.os.Handler().postDelayed(()->{try{check(WatchService.running);check(AppRuntime.book.enabled(fake.uid,"42"));check(fake.posts==0);android.util.Log.i("DreamVaultTest","FOREGROUND_MONITOR_STARTED_NO_SUBMIT_WHEN_FULL");long before=AppRuntime.book.snapshot(fake.uid).getJSONArray("tasks").getJSONObject(0).optLong("at");moveTaskToBack(true);new android.os.Handler().postDelayed(()->{try{check(WatchService.running&&fake.details>=2&&fake.posts==0);android.util.Log.i("DreamVaultTest","BACKGROUND_NEXT_POLL_OK_NO_SUBMIT_WHEN_FULL");stopService(new android.content.Intent(this,WatchService.class));new android.os.Handler().postDelayed(()->{try{check(!WatchService.running&&!AppRuntime.book.enabled(fake.uid,"42"));AppRuntime.book.clear();AppRuntime.session.clear();fake.logout();android.util.Log.i("DreamVaultTest","FOREGROUND_MONITOR_STOP_AND_STATE_OK");}catch(Exception e){fail(e);}finally{finish();}},1000);}catch(Exception e){fail(e);}},62000);}catch(Exception e){fail(e);}},2500);
 }catch(Exception e){fail(e);}}

 void testCompletion(){web.evaluateJavascript("tab='mine';filter='all';creditFilter='all';completionFilter='all';activityState={tasks:[],done:{}};collections.mine={items:[{id:'99',name:'个人进度测试',state:'open'}],page:1,more:false,busy:false};render();document.querySelector('[data-done]').click();setTimeout(function(){AndroidQuery.completed(!!activityState.done['99']&&document.querySelector('[data-done]').checked);},150);",null);}

}
