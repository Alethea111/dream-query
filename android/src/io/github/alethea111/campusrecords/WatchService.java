package io.github.alethea111.campusrecords;
import android.app.*;
import android.content.*;
import android.os.*;
import org.json.*;
import java.util.concurrent.*;

/** User-started, visible, stoppable monitoring; no automatic password login. */
public class WatchService extends Service {
 static volatile boolean running=false;static final String CHANNEL="activity_watch";static final int NOTE=41;
 final ScheduledExecutorService worker=Executors.newSingleThreadScheduledExecutor();Api api;ActivityBook book;volatile boolean stopped=false;String owner;
 @Override public void onCreate(){super.onCreate();api=AppRuntime.get(this);book=AppRuntime.book;owner=api.uid;NotificationManager nm=getSystemService(NotificationManager.class);nm.createNotificationChannel(new NotificationChannel(CHANNEL,"活动名额监测",NotificationManager.IMPORTANCE_LOW));}
 Notification notification(String message){PendingIntent open=PendingIntent.getActivity(this,1,new Intent(this,MainActivity.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);PendingIntent stop=PendingIntent.getService(this,2,new Intent(this,WatchService.class).setAction("STOP"),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);return new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_popup_sync).setContentTitle("到梦空间查询台 · 名额监测").setContentText(message).setContentIntent(open).setOngoing(true).addAction(new Notification.Action.Builder(null,"停止全部",stop).build()).build();}
 @Override public int onStartCommand(Intent intent,int flags,int id){if(intent!=null&&"STOP".equals(intent.getAction())){pause("已手动停止后台监测。");stopSelf();return START_NOT_STICKY;}try{startForeground(NOTE,notification("约每 60 秒检查一次；有名额时尝试自动报名。"));}catch(Exception e){pause("无法开启监测通知，请检查系统权限。");stopSelf();return START_NOT_STICKY;}if(!running){running=true;worker.scheduleWithFixedDelay(this::tick,0,60,TimeUnit.SECONDS);}return START_NOT_STICKY;}
 void pause(String message){try{book.pause(owner,message);}catch(Exception ignored){}}
 void tick(){if(stopped)return;PowerManager.WakeLock lock=null;try{
  if(!owner.equals(api.uid)){pause("账号已切换，旧账号监测已停止。");stopSelf();return;}if(!api.valid()){pause("登录已失效，请手动登录后重新开启监测。");AppRuntime.session.clear();new CredentialVault(this).pause();stopSelf();return;}
  JSONArray tasks=book.snapshot(owner).getJSONArray("tasks");boolean any=false;
  lock=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"dream-query:watch");lock.acquire(120000);
  for(int i=0;i<tasks.length()&&!stopped;i++){JSONObject t=tasks.getJSONObject(i);String aid=t.getString("id"),name=t.optString("name");if(!book.enabled(owner,aid))continue;any=true;
   try{JSONObject result=api.enroll(aid,()->!stopped&&book.enabled(owner,aid)&&owner.equals(api.uid));String state=result.getString("state"),message=result.getString("message");boolean wait=state.equals("waiting");if(book.enabled(owner,aid)||state.equals("joined")||state.equals("submitted"))book.watch(owner,aid,name,wait,wait?"watching":state,message);getSystemService(NotificationManager.class).notify(NOTE,notification(name+"："+message));if(!wait)resultNotice(aid,name,message);}
   catch(Api.Failure e){if(e.expired){AppRuntime.expire(this);return;}boolean retry=e.code.isEmpty()&&e.getMessage().contains("无法连接到梦空间")||!e.code.isEmpty()&&(e.getMessage().contains("名额已满")||e.getMessage().contains("不在报名时间")||e.getMessage().contains("未开始"));if(book.enabled(owner,aid))book.watch(owner,aid,name,retry,retry?"watching":"paused",e.getMessage());if(!retry)resultNotice(aid,name,e.getMessage());}
   catch(Exception e){if(book.enabled(owner,aid))book.watch(owner,aid,name,false,"paused","查询或报名结果未能确认，请到官方 App 核对后再开启。");}
  }
  if(!any||!hasEnabled())stopSelf();
 }catch(Exception e){pause("本地监测发生错误，请重新开启。");stopSelf();}finally{if(lock!=null&&lock.isHeld())lock.release();}}
 boolean hasEnabled()throws Exception{JSONArray tasks=book.snapshot(owner).getJSONArray("tasks");for(int i=0;i<tasks.length();i++)if(tasks.getJSONObject(i).optBoolean("enabled"))return true;return false;}
 void resultNotice(String id,String name,String message){PendingIntent open=PendingIntent.getActivity(this,3,new Intent(this,MainActivity.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);getSystemService(NotificationManager.class).notify(100+Math.abs(id.hashCode()%100000),new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(name).setContentText(message).setContentIntent(open).setAutoCancel(true).build());}
 @Override public void onTimeout(int startId,int type){stopped=true;pause("系统后台运行时限已到，请打开查询台重新开启监测。");stopSelf();}
 @Override public void onTaskRemoved(Intent rootIntent){/* Keep the explicitly enabled foreground task when the activity is swiped away. */}
 @Override public void onDestroy(){stopped=true;running=false;worker.shutdownNow();pause("后台服务已停止，请打开查询台重新开启监测。");super.onDestroy();}
 @Override public IBinder onBind(Intent intent){return null;}
}
