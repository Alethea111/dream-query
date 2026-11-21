package io.github.alethea111.campusrecords;
import android.content.Context;
import org.json.*;
/** Reuses the original login session; the monitoring service never password-logs in. */
final class AppRuntime {
 static Api api;static ActivityBook book;static CredentialVault session;
 static synchronized Api get(Context c){if(api!=null)return api;api=new Api();book=new ActivityBook(c);session=new CredentialVault(c,"encrypted_session","dream_query_session_v1","session.v1");try{JSONObject saved=session.load();if(saved!=null){api.uid=saved.getString("uid");api.token=saved.getString("token");api.loginAt=saved.getLong("at");api.ua=saved.getString("ua");api.profile=saved.getJSONObject("profile");if(!api.valid()){api.logout();session.clear();new CredentialVault(c).pause();}}}catch(Exception e){api.logout();session.clear();new CredentialVault(c).pause();}try{if(!WatchService.running&&!api.uid.isEmpty())book.pause(api.uid,"上次后台监测已中断，请手动重新开启。");}catch(Exception ignored){}return api;}
 static synchronized void saveSession(boolean remember)throws Exception{if(!remember){session.clear();return;}session.store(MainActivity.obj("uid",api.uid,"token",api.token,"at",api.loginAt,"ua",api.ua,"profile",api.profile));}
 static synchronized void expire(Context c){String uid=api.uid;try{book.pause(uid,"登录已失效，请手动登录后重新开启监测。");}catch(Exception ignored){}api.logout();session.clear();new CredentialVault(c).pause();c.stopService(new android.content.Intent(c,WatchService.class));}
}
