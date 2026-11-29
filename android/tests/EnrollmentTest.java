package io.github.alethea111.campusrecords;
import static io.github.alethea111.campusrecords.Api.*;
import org.json.*;
final class EnrollmentTest {
 static void check(boolean ok)throws Exception{if(!ok)throw new Exception("Enrollment assertion failed");}
 static JSONObject detail(int left,boolean allowed){return MainActivity.obj("activityId","42","status","3","joinMaxNum",10,"joinNum",10-left,"canJoin",allowed);}
 static void selfTest()throws Exception{if(!sign(fields("uid","100001","token","TEST_ONLY","version","5.0.0","keyword","阅读")).equals("EDB6086AA1373E877E0FDBA55A2312F8"))throw new Exception("签名自检失败");if(!password("Example#2026").equals("EDD438D0D01D6A4BBC2B68118CF1A7D1"))throw new Exception("密码编码自检失败");String d=envelope(fields("page","1"));if(android.util.Base64.decode(d.replace(" ",""),android.util.Base64.DEFAULT).length<128)throw new Exception("请求封装自检失败");android.util.Log.i("DreamQuery","CRYPTO_SELFTEST_OK");}
 static class Fake extends Api {
  int posts=0,details=0;JSONObject raw=EnrollmentTest.detail(1,true),info=MainActivity.obj("list",new JSONArray());boolean network=false;
  Fake(){uid="TEST";token="TEST_TOKEN";loginAt=System.currentTimeMillis();profile=MainActivity.obj("name","测试学生");}
  @Override synchronized JSONObject call(String path,java.util.Map<String,String> p,boolean ts)throws Exception{if(path.endsWith("/detail")){details++;if(posts>0)return MainActivity.obj("activityId","42","signUpId","77");return raw;}if(path.endsWith("/info"))return info;if(path.endsWith("/submit")){posts++;check(ts);check(p.get("jPushId").equals(new JSONObject(ua).getString("jPushId")));if(network)throw new Failure("模拟网络超时",false);return new JSONObject();}throw new Exception("Unexpected test route");}
 }
 static void testRegisteredPages()throws Exception{
  class Pages extends Api{
   boolean repeat;
   @Override synchronized JSONObject call(String path,java.util.Map<String,String> args,boolean ts)throws Exception{
    check(path.endsWith("/mine/list"));
    int page=Integer.parseInt(args.get("page"));
    JSONArray rows=new JSONArray();
    int from=page==1||repeat?1:20,to=page==1||repeat?20:28;
    for(int id=from;id<=to;id++)rows.put(MainActivity.obj("activityId",id,"activityName","测试"+id));
    return MainActivity.obj("list",rows,"haveMore",page==1||repeat?1:0,"total",28);
   }
  }
  Pages api=new Pages();
  JSONObject all=api.registeredActivities();
  check(all.getBoolean("complete") && all.getInt("page")==2 && all.getJSONArray("items").length()==28);
  api.repeat=true;
  try{api.registeredActivities();throw new Exception("Repeated page accepted");}
  catch(Api.Failure expected){check(expected.getMessage().contains("重复页"));}
  android.util.Log.i("DreamVaultTest","REGISTERED_MULTI_PAGE_AND_DUPLICATE_OK");
 }
 static void testAllSearchNoKeyword()throws Exception{
  class Catalog extends Api{
   java.util.Map<String,String> lastArgs;
   @Override synchronized JSONObject call(String path,java.util.Map<String,String> args,boolean ts)throws Exception{
    check(path.equals("/v2/activity/activities"));
    check(ts);
    lastArgs=new java.util.HashMap<>(args);
    JSONArray list=new JSONArray()
     .put(MainActivity.obj("activityId","88","activityName","PPT 分享会","status","3","address","腾讯会议","joinstartdate","2026-11-28 12:00:00","joinenddate","2026-11-30 12:00:00","activityStartTime","2026-11-30 14:30:00","activityEndTime","2026-11-30 16:00:00"));
    return MainActivity.obj("list",list,"haveMore",0);
   }
  }
  Catalog api=new Catalog();
  JSONObject page=api.all(1,"ppt");
  check(api.lastArgs!=null&&"1".equals(api.lastArgs.get("page"))&&!api.lastArgs.containsKey("keyword"));
  JSONObject item=page.getJSONArray("items").getJSONObject(0);
  check("online".equals(item.getString("mode"))&&"线上".equals(item.getString("mode_label")));
  check(item.getLong("start_at")==java.time.LocalDateTime.of(2026,11,30,14,30).atZone(java.time.ZoneId.of("Asia/Shanghai")).toInstant().toEpochMilli());
  check(item.getLong("end_at")>item.getLong("start_at"));
  check(item.getLong("signup_start_at")==java.time.LocalDateTime.of(2026,11,28,12,0).atZone(java.time.ZoneId.of("Asia/Shanghai")).toInstant().toEpochMilli());
  check(item.getLong("signup_end_at")>item.getLong("signup_start_at"));
  check("offline".equals(Api.activityMode(MainActivity.obj("address","图书馆报告厅"))));
  check("online".equals(Api.activityMode(MainActivity.obj("isOnline",true))));
  check("offline".equals(Api.activityMode(MainActivity.obj("isOnline",false))));
  check("unknown".equals(Api.activityMode(MainActivity.obj("activityName","普通校园活动"))));
  check(Api.activityStartTime(MainActivity.obj("activitytime","2026-11-30 09:00-11:00"))==java.time.LocalDateTime.of(2026,11,30,9,0).atZone(java.time.ZoneId.of("Asia/Shanghai")).toInstant().toEpochMilli());
  check(Api.activityStartTime(MainActivity.obj("startdate","2026.11.30 9:05"))>0);
  check(Api.activityStartTime(MainActivity.obj("startdateDate","2026年11月30日 19:00"))>0);
  check(Api.activityStartTime(MainActivity.obj("activityStartTime","待定","startdate","2026-12-01"))>0);
  android.util.Log.i("DreamVaultTest","CATALOG_SEARCH_MODE_ACTIVITY_TIME_OK");
 }
 static void run(android.content.Context c)throws Exception{
  selfTest();
  Api api=new Api();
  long now=Api.activityTime(MainActivity.obj("t","2026-11-21 21:00:00"),"t");
  check(now>0);
  check(Api.activityPhase(MainActivity.obj("statusCode",3),now).equals("open"));
  check(Api.activityPhase(MainActivity.obj("status","报名已满"),now).equals("open"));
  check(Api.activityPhase(MainActivity.obj("statusText","报名已结束","startdateDate","2026-11-20 09:00:00","enddateDate","2026-11-22 22:00:00"),now).equals("running"));
  check(Api.activityPhase(MainActivity.obj("joinstartdate","2026-11-20 09:00:00","joinenddate","2026-11-22 22:00:00"),now).equals("open"));
  check(api.normalize(MainActivity.obj("activityid",42,"statusCode",3)).getString("id").equals("42"));
  android.util.Log.i("DreamVaultTest","CATALOG_PHASES_OK");
  testRegisteredPages();
  testAllSearchNoKeyword();
  check(Enrollment.state(new JSONObject()).getString("action").equals("unknown"));check(Enrollment.state(detail(0,false)).getString("action").equals("watch"));
  Fake f=new Fake();check(f.enroll("42",()->true).getString("state").equals("joined")&&f.posts==1&&f.details==2);
  f=new Fake();f.raw=detail(0,false);check(f.enroll("42",()->true).getString("state").equals("waiting")&&f.posts==0);
  f=new Fake();f.raw=detail(1,false);check(f.enroll("42",()->true).getString("state").equals("paused")&&f.posts==0);
  f=new Fake();check(f.enroll("42",()->false).getString("state").equals("paused")&&f.posts==0);
  f=new Fake();f.raw=MainActivity.obj("signUpId","77");check(f.enroll("42",()->true).getString("state").equals("joined")&&f.posts==0);
  f=new Fake();f.info=MainActivity.obj("list",new JSONArray().put(MainActivity.obj("title","学号","notNull",true)));try{f.enroll("42",()->true);throw new Exception("Missing required field accepted");}catch(Api.Failure e){check(f.posts==0);}
  f=new Fake();f.info=MainActivity.obj("needVerify",true);try{f.enroll("42",()->true);throw new Exception("Captcha accepted");}catch(Api.Failure e){check(f.posts==0);}
  f=new Fake();f.network=true;try{f.enroll("42",()->true);throw new Exception("Uncertain result accepted");}catch(Api.Failure e){check(e.getMessage().contains("不会自动重复提交")&&f.posts==1);}
  ActivityBook book=new ActivityBook(c);book.clear();book.done("OWNER_A","42",true);book.watch("OWNER_A","42","测试活动",true,"watching","测试");check(book.snapshot("OWNER_A").getJSONObject("done").optBoolean("42"));check(book.snapshot("OWNER_B").getJSONArray("tasks").length()==0&&!book.snapshot("OWNER_B").getJSONObject("done").optBoolean("42"));check(new ActivityBook(c).snapshot("OWNER_A").getJSONObject("done").optBoolean("42"));book.pause("OWNER_A","测试暂停");check(!book.enabled("OWNER_A","42"));book.clear();check(new ActivityBook(c).snapshot("OWNER_A").getJSONArray("tasks").length()==0);
  AppRuntime.api=new Fake();AppRuntime.book=new ActivityBook(c);AppRuntime.session=new CredentialVault(c,"encrypted_session","dream_query_session_v1","session.v1");String token=AppRuntime.api.token,ua=AppRuntime.api.ua;AppRuntime.book.watch(AppRuntime.api.uid,"42","中断恢复测试",true,"watching","测试");AppRuntime.saveSession(true);AppRuntime.api=null;Api restored=AppRuntime.get(c);check(restored.valid()&&restored.token.equals(token)&&restored.ua.equals(ua));check(!AppRuntime.book.enabled(restored.uid,"42"));AppRuntime.book.clear();AppRuntime.saveSession(false);AppRuntime.api=null;check(!AppRuntime.get(c).valid());AppRuntime.session.clear();android.util.Log.i("DreamVaultTest","ENCRYPTED_SESSION_REUSE_AND_OPT_OUT_OK");
  android.util.Log.i("DreamVaultTest","ENROLLMENT_AND_OWNER_STATE_OK: availability, eligibility, captcha, forms, single submit, verification, uncertain result, cancellation, persistence and account isolation");
 }
}
