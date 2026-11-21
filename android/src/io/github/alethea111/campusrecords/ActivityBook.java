package io.github.alethea111.campusrecords;
import android.content.Context;
import org.json.*;
/** One synchronized owner-scoped encrypted store shared by UI and service. */
final class ActivityBook {
 final CredentialVault vault;JSONObject data;
 ActivityBook(Context c){vault=new CredentialVault(c,"encrypted_activities","dream_query_activities_v1","activities.v1");try{data=vault.load();}catch(Exception e){vault.clear();}if(data==null)data=new JSONObject();}
 String key(String uid,String id){return uid+"/"+id;}
 synchronized JSONObject snapshot(String uid)throws Exception{JSONArray tasks=new JSONArray();JSONObject done=new JSONObject();java.util.Iterator<String> keys=data.keys();while(keys.hasNext()){String k=keys.next();if(!k.startsWith(uid+"/"))continue;JSONObject row=data.getJSONObject(k);if(row.optBoolean("done"))done.put(k.substring(uid.length()+1),true);if(row.has("watch"))tasks.put(row.getJSONObject("watch"));}return MainActivity.obj("tasks",tasks,"done",done,"running",WatchService.running);}
 synchronized JSONObject row(String uid,String id)throws Exception{JSONObject r=data.optJSONObject(key(uid,id));return r==null?new JSONObject():new JSONObject(r.toString());}
 synchronized void put(String uid,String id,JSONObject r)throws Exception{JSONObject next=new JSONObject(data.toString());next.put(key(uid,id),r);vault.store(next);data=next;}
 synchronized void done(String uid,String id,boolean value)throws Exception{JSONObject r=row(uid,id);r.put("done",value);put(uid,id,r);}
 synchronized void watch(String uid,String id,String name,boolean enabled,String status,String message)throws Exception{JSONObject r=row(uid,id);r.put("watch",MainActivity.obj("id",id,"name",name,"enabled",enabled,"status",status,"message",message,"at",System.currentTimeMillis()/1000.0));put(uid,id,r);}
 synchronized boolean enabled(String uid,String id){JSONObject r=data.optJSONObject(key(uid,id));JSONObject w=r==null?null:r.optJSONObject("watch");return w!=null&&w.optBoolean("enabled");}
 synchronized void pause(String uid,String message)throws Exception{JSONArray tasks=snapshot(uid).getJSONArray("tasks");for(int i=0;i<tasks.length();i++){JSONObject t=tasks.getJSONObject(i);if(t.optBoolean("enabled"))watch(uid,t.getString("id"),t.optString("name"),false,"paused",message);}}
 synchronized boolean clear(){data=new JSONObject();return vault.clear();}
}
