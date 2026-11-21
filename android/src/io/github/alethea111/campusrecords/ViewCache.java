package io.github.alethea111.campusrecords;
import android.content.Context;
import org.json.*;
/** Encrypted last-successful personal view; reading it never logs in. */
final class ViewCache {
 final CredentialVault vault;JSONObject data;
 ViewCache(Context c){vault=new CredentialVault(c,"encrypted_view_cache","dream_query_views_v1","views.v1");try{data=vault.load();}catch(Exception ignored){}if(data==null)data=new JSONObject();}
 synchronized JSONObject read(){try{return new JSONObject(data.toString());}catch(Exception e){return new JSONObject();}}
 synchronized void profile(Api api)throws Exception{if(!api.uid.equals(data.optString("uid")))data=new JSONObject();data.put("uid",api.uid);data.put("profile",api.profile);data.put("paused",false);vault.store(data);}
 synchronized void put(String key,JSONObject value)throws Exception{data.put(key,value);vault.store(data);}
 synchronized void pause()throws Exception{data.put("paused",true);vault.store(data);}
 synchronized boolean clear(){data=new JSONObject();return vault.clear();}
}
