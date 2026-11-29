package io.github.alethea111.campusrecords;
import org.json.*;
import java.util.*;
import java.net.*;
import java.io.*;
import java.math.*;
import java.security.*;
import java.security.spec.RSAPublicKeySpec;
import javax.crypto.*;
import javax.crypto.spec.*;

/** Protocol derived from LinXiaoAn7/dream-monitor (MIT). AppRuntime optionally encrypts the reusable session on this device. */
public class Api {
 static final String HOST="https://appdmkj.5idream.net", VERSION="5.0.0";
 static final String MODULUS="9eed813259ad13f963176bcab53d04a8d8dd79e85cfa73588dd162cc9b9747d4a05d1a8fd11ce7cb38186729bfdd82f6b24141df2b3b021f0d0f9bca4d1120e11554e5fd79dd8373b8025f8bf17a03e463dea876bc4862e8ad19cb38f864ea74e4aa53ef15735801dc8fcd3e98e75ef5133d50d8515c5b88d40d3a39b055f6ab";
 volatile String uid="",token="";String ua;volatile long loginAt=0;long lastCall=0;JSONObject profile=new JSONObject();Map<String,JSONObject> personal=new HashMap<>();
 interface Progress {void update(String message);}
 static class Failure extends Exception {boolean expired;String code="";Failure(String s,boolean e){super(s);expired=e;}Failure(String s,boolean e,String c){this(s,e);code=c;}}
 Api(){long now=System.currentTimeMillis();ua=MainActivity.obj("channelName","dmkj_Android","countryCode","CN","createTime",now,"modifyTime",now,"startTime",now,"device","OnePlus PJE110","hardware","qcom","jPushId",UUID.randomUUID().toString().replace("-","").substring(0,20),"operator","wifi","screenResolution","1264-2584","sysVersion","Android 15 35","system","android","uuid",UUID.randomUUID().toString().replace("-",""),"version",VERSION).toString();}
 boolean valid(){return !uid.isEmpty()&&!token.isEmpty()&&System.currentTimeMillis()-loginAt<8*3600000L;}
 synchronized void logout(){uid="";token="";profile=new JSONObject();personal.clear();}
 static Map<String,String> fields(String... v){TreeMap<String,String> m=new TreeMap<>();for(int i=0;i<v.length;i+=2)m.put(v[i],v[i+1]);return m;}
 static byte[] bytes(String s)throws Exception{return s.getBytes("UTF-8");}
 static String canonical(Map<String,String> m){StringBuilder b=new StringBuilder("{");for(Map.Entry<String,String> e:new TreeMap<>(m).entrySet()){if(b.length()>1)b.append(',');b.append(JSONObject.quote(e.getKey())).append(':').append(JSONObject.quote(e.getValue()));}return b.append('}').toString();}
 static String hex(byte[] v){StringBuilder b=new StringBuilder();for(byte x:v)b.append(String.format(Locale.ROOT,"%02x",x&255));return b.toString();}
 static String sign(Map<String,String> p)throws Exception{String h=hex(MessageDigest.getInstance("SHA-512").digest(bytes(canonical(p))));StringBuilder selected=new StringBuilder();for(int i=1;i<h.length();i+=4)selected.append(h.charAt(i));return hex(MessageDigest.getInstance("MD5").digest(bytes(selected.toString()))).toUpperCase(Locale.ROOT);}
 static String b64(byte[] b){return android.util.Base64.encodeToString(b,android.util.Base64.NO_WRAP);}
 static String spaced(String s){StringBuilder b=new StringBuilder();for(int i=0;i<s.length();i+=60){if(i>0)b.append(' ');b.append(s.substring(i,Math.min(i+60,s.length())));}return b.toString();}
 static String envelope(Map<String,String> p)throws Exception{byte[] key=new byte[16];String chars="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";SecureRandom random=new SecureRandom();for(int i=0;i<16;i++)key[i]=(byte)chars.charAt(random.nextInt(chars.length()));Cipher aes=Cipher.getInstance("AES/CBC/PKCS5Padding");aes.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new IvParameterSpec(bytes("1628092121312213")));String part=spaced(b64(aes.doFinal(bytes(canonical(p)))));Cipher rsa=Cipher.getInstance("RSA/ECB/PKCS1Padding");rsa.init(Cipher.ENCRYPT_MODE,KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(new BigInteger(MODULUS,16),BigInteger.valueOf(65537))));return spaced(b64(bytes(part+"=="+b64(rsa.doFinal(key)))));}
 static String password(String value)throws Exception{Cipher c=Cipher.getInstance("DES/ECB/PKCS5Padding");c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(bytes("51434574"),"DES"));return hex(c.doFinal(bytes(value))).toUpperCase(Locale.ROOT);}
 synchronized JSONObject call(String path,Map<String,String> extra,boolean timestamp)throws Exception{
  TreeMap<String,String> p=new TreeMap<>();p.put("uid",uid);p.put("token",token);p.put("version",VERSION);p.putAll(extra);if(timestamp)p.put("timestamp",String.valueOf(System.currentTimeMillis()));p.put("signToken",sign(p));
  long wait=lastCall+650-System.currentTimeMillis();if(wait>0)Thread.sleep(wait);lastCall=System.currentTimeMillis();
  HttpURLConnection con=(HttpURLConnection)new URL(HOST+path).openConnection();con.setConnectTimeout(22000);con.setReadTimeout(22000);con.setRequestMethod("POST");con.setDoOutput(true);con.setRequestProperty("Content-Type","application/x-www-form-urlencoded");con.setRequestProperty("User-Agent","okhttp/3.11.0");con.setRequestProperty("standardUA",ua);
  try{byte[] body=bytes("d="+URLEncoder.encode(envelope(p),"UTF-8"));con.setFixedLengthStreamingMode(body.length);try(OutputStream out=con.getOutputStream()){out.write(body);}int status=con.getResponseCode();InputStream stream=status>=400?con.getErrorStream():con.getInputStream();if(stream==null)throw new Failure("到梦空间暂未响应，请重试。",false);ByteArrayOutputStream buffer=new ByteArrayOutputStream();try(InputStream in=stream){byte[] data=new byte[8192];int n;while((n=in.read(data))!=-1){if(buffer.size()+n>10*1024*1024)throw new Failure("响应过大，请稍后重试。",false);buffer.write(data,0,n);}}
   JSONObject response=new JSONObject(buffer.toString("UTF-8"));String code=response.optString("code");if(!code.equals("100")){JSONObject sheet=response.optJSONObject("actionSheet");String message=sheet==null?response.optString("msg","请求失败"):sheet.optString("content","请求失败");throw new Failure(message+"（"+code+"）",Arrays.asList("10004","10005","10007").contains(code),code);}Object data=response.opt("data");if(data instanceof JSONObject)return (JSONObject)data;if(data instanceof JSONArray)return MainActivity.obj("list",data);return new JSONObject();
  }catch(IOException e){throw new Failure("无法连接到梦空间，请检查网络后重试。",false);}finally{con.disconnect();}}
 synchronized void login(String account,String pass)throws Exception{logout();if(account.trim().isEmpty()||pass.isEmpty())throw new Failure("请填写账号和密码。",false);JSONObject data=call("/v2/login/phone",fields("account",account.trim(),"pwd",password(pass)),false);uid=data.optString("uid");token=data.optString("token");loginAt=System.currentTimeMillis();if(!valid())throw new Failure("登录未返回有效凭证。",false);profile=MainActivity.obj("name",pick(data,"displayName","name"),"school",data.optString("schoolName"),"college",data.optString("collegeName"));}
 static String pick(JSONObject o,String... keys){for(String k:keys){Object v=o.opt(k);if(v!=null&&v!=JSONObject.NULL&&!v.toString().isEmpty())return v.toString();}return "";}
 JSONArray points()throws Exception{JSONArray a=call("/v3/user/mine_homepage",fields("page","1"),true).optJSONArray("accountList"),out=new JSONArray();if(a!=null)for(int i=0;i<a.length();i++){JSONObject x=a.getJSONObject(i);out.put(MainActivity.obj("label",pick(x,"accountTypeSchoolName","accountTypeName"),"value",x.has("accountMoney")?x.optString("accountMoney"):"—"));}return out;}
 JSONObject registeredActivities() throws Exception {
  LinkedHashMap<String,JSONObject> activities=new LinkedHashMap<>();
  int declared=-1;
  for(int page=1;page<=500;page++){
   JSONObject data=call("/v2/activity/mine/list",fields("page",String.valueOf(page),"keyword","","type","1"),false);
   JSONArray rows=data.optJSONArray("list");
   if(rows==null)rows=data.optJSONArray("rows");
   if(rows==null)throw new Failure("报名列表格式发生变化。",false);
   int before=activities.size();
   for(int i=0;i<rows.length();i++){
    JSONObject raw=rows.getJSONObject(i),item=normalize(raw);
    String id=item.optString("id");
    if(id.isEmpty())throw new Failure("报名记录缺少活动编号，请稍后刷新。",false);
    personal.put(id,raw);
    activities.put(id,item);
   }
   declared=data.optInt("total",declared);
   String more=pick(data,"haveMore").trim();
   if(rows.length()==0 && ("1".equals(more)||"true".equalsIgnoreCase(more)||activities.size()<declared))
    throw new Failure("报名列表提前结束，本次未能确认总数。",false);
   if(rows.length()==0 || (activities.size()>=declared && ("0".equals(more) || "false".equalsIgnoreCase(more)))){
    return MainActivity.obj("items",new JSONArray(activities.values()),"page",page,"more",false,
      "complete",true,"at",System.currentTimeMillis()/1000.0);
   }
   if(activities.size()==before)throw new Failure("报名列表返回重复页，本次未能确认总数。",false);
  }
  throw new Failure("报名列表仍有后续页，本次未能确认总数。",false);
 }
 JSONObject detail(String id)throws Exception{JSONObject data=call("/v2/activity/detail",fields("activityId",id),false);String detailScore=pick(data,"score","credit","creditScore");JSONObject r=personal.get(id);if(r!=null){Iterator<String> keys=r.keys();while(keys.hasNext()){String key=keys.next();Object v=r.opt(key);if(v!=null&&v!=JSONObject.NULL&&!v.toString().isEmpty())data.put(key,v);}}data.put("activityId",id);JSONObject n=normalize(data);if(!detailScore.isEmpty()){n.put("score",detailScore);n.put("score_label","活动详情分值");}return n;}
 private static final java.time.ZoneId ACTIVITY_ZONE=java.time.ZoneId.of("Asia/Shanghai");
 private static final java.util.regex.Pattern FLEX_TIME=java.util.regex.Pattern.compile("^(\\d{4})[-/.年](\\d{1,2})[-/.月](\\d{1,2})日?(?:\\s*T?\\s*(\\d{1,2})[:：](\\d{1,2})(?:[:：](\\d{1,2}))?)?");
 static final String[] START_TIME_KEYS={"activityStartTime","startdateDate","startdate","startTime","beginTime","activitytime"};
 static final String[] END_TIME_KEYS={"activityEndTime","enddateDate","enddate","endTime","finishTime"};
 static final String[] SIGNUP_START_KEYS={"joinstartdate","joinStartDate","joinstartdateDate","joinStartTime","signupStartTime","signStartTime","applyStartTime","enrollStartTime","registrationStartTime"};
 static final String[] SIGNUP_END_KEYS={"joinenddate","joinEndDate","joinenddateDate","joinEndTime","signupEndTime","signEndTime","applyEndTime","enrollEndTime","registrationEndTime"};
 static final String[] SIGNUP_RAW_KEYS={"joindate","joinDate","signupTime","signTime","registrationTime"};
 private static final java.util.regex.Pattern ONLINE_TEXT=java.util.regex.Pattern.compile(".*(?:线上|网络|在线|云端|online|腾讯会议|钉钉|直播|qq群|微信群|网课|问卷星|学习通|雨课堂|易班|bilibili|b站|zoom|飞书|视频号|公众号|小红书|抖音|微博|网页|小程序|app内).*",java.util.regex.Pattern.CASE_INSENSITIVE);
 private static final java.util.regex.Pattern OFFLINE_TEXT=java.util.regex.Pattern.compile(".*(?:线下|现场|实地|offline).*",java.util.regex.Pattern.CASE_INSENSITIVE);
 private static final java.util.regex.Pattern ONLINE_TITLE=java.util.regex.Pattern.compile(".*(?:线上|云端|网课|腾讯会议|直播).*",java.util.regex.Pattern.CASE_INSENSITIVE);
 static long activityTime(JSONObject row,String... keys){
  String raw=pick(row,keys).trim();
  if(raw.isEmpty())return 0;
  if(raw.matches("[0-9]{10}|[0-9]{13}"))
   return raw.length()==13?Long.parseLong(raw):Long.parseLong(raw)*1000;
  String iso=raw.replace(' ','T').replace('/','-');
  try{return java.time.Instant.parse(iso).toEpochMilli();}
  catch(java.time.format.DateTimeParseException ignored){}
  try{return java.time.LocalDateTime.parse(iso).atZone(ACTIVITY_ZONE).toInstant().toEpochMilli();}
  catch(java.time.format.DateTimeParseException ignored){}
  java.util.regex.Matcher m=FLEX_TIME.matcher(raw);
  if(m.lookingAt()){
   try{
    int y=Integer.parseInt(m.group(1)),mo=Integer.parseInt(m.group(2)),d=Integer.parseInt(m.group(3));
    int h=m.group(4)==null?0:Integer.parseInt(m.group(4)),mi=m.group(5)==null?0:Integer.parseInt(m.group(5)),s=m.group(6)==null?0:Integer.parseInt(m.group(6));
    return java.time.LocalDateTime.of(y,mo,d,h,mi,s).atZone(ACTIVITY_ZONE).toInstant().toEpochMilli();
   }catch(Exception ignored){}
  }
  return 0;
 }
 static String activityMode(JSONObject row){
  String onlineFlag=pick(row,"isOnline","onlineFlag","online").trim().toLowerCase(Locale.ROOT);
  if(onlineFlag.equals("1")||onlineFlag.equals("true"))return "online";
  if(onlineFlag.equals("0")||onlineFlag.equals("false"))return "offline";
  String offlineFlag=pick(row,"isOffline","offlineFlag").trim().toLowerCase(Locale.ROOT);
  if(offlineFlag.equals("1")||offlineFlag.equals("true"))return "offline";
  if(offlineFlag.equals("0")||offlineFlag.equals("false"))return "online";
  String modeText=pick(row,"onlineTypeName","activityModeName","modeName","activityFormName","activityForm","activityTypeName","addressTypeName","activityMode","onlineType","joinWayDesc").trim();
  if(!modeText.isEmpty()){
   if(ONLINE_TEXT.matcher(modeText).matches())return "online";
   if(OFFLINE_TEXT.matcher(modeText).matches())return "offline";
  }
  String place=pick(row,"address","place","location","venue").trim();
  if(!place.isEmpty()&&!place.equals("地点见详情")&&!place.equals("待定")&&!place.equals("无")&&!place.equals("—")&&!place.equals("-")){
   if(ONLINE_TEXT.matcher(place).matches())return "online";
   if(OFFLINE_TEXT.matcher(place).matches())return "offline";
   return "offline";
  }
  String title=pick(row,"activityName","name","title").trim();
  if(!title.isEmpty()){
   if(ONLINE_TITLE.matcher(title).matches())return "online";
   if(title.contains("线下"))return "offline";
  }
  return "unknown";
 }
 static long activityStartTime(JSONObject row){
  for(String key:START_TIME_KEYS){long t=activityTime(row,key);if(t>0)return t;}
  return 0;
 }
 static long activityEndTime(JSONObject row){
  for(String key:END_TIME_KEYS){long t=activityTime(row,key);if(t>0)return t;}
  return 0;
 }
 static long activitySignupStart(JSONObject row){
  for(String key:SIGNUP_START_KEYS){long t=activityTime(row,key);if(t>0)return t;}
  return 0;
 }
 static long activitySignupEnd(JSONObject row){
  for(String key:SIGNUP_END_KEYS){long t=activityTime(row,key);if(t>0)return t;}
  return 0;
 }
 static String activityPhase(JSONObject row,long now){
  String code=pick(row,"status","activityStatus","state","statusCode").trim();
  String label=pick(row,"statusText","activityStatusText","statusName","activityStatusName");
  String text=(label.isEmpty()?code:label).replaceAll("\\s+","");
  String lifecycle=text.replaceAll("报名(?:已)?(?:截止|结束)","");
  if(lifecycle.matches(".*(?:已结束|已完结|已取消|已终止).*"))return "ended";
  if(text.matches(".*(?:报名(?:中|进行中|开放中|已满)|名额已满|正在报名).*"))return "open";
  if(lifecycle.contains("进行中"))return "running";
  if(lifecycle.matches(".*(?:即将开始|未开始|待开始|未开放).*"))return "soon";
  long start=activityTime(row,"startdateDate","activityStartTime","startdate","startTime","beginTime");
  long end=activityTime(row,"enddateDate","activityEndTime","enddate","endTime","finishTime");
  long signupStart=activityTime(row,"joinstartdate","joinStartDate","joinstartdateDate","signupStartTime","signStartTime","registrationStartTime");
  long signupEnd=activityTime(row,"joinenddate","joinEndDate","joinenddateDate","signupEndTime","signEndTime","registrationEndTime");
  if(end>0&&now>=end)return "ended";
  if(signupStart>0&&signupEnd>signupStart&&now>=signupStart&&now<signupEnd)return "open";
  if(start>0&&now>=start&&end>now)return "running";
  if(signupStart>now||start>now)return "soon";
  switch(code.toLowerCase(Locale.ROOT)){
   case "1":case "2":case "soon":return "soon";
   case "3":case "open":case "full":return "open";
   case "4":case "running":return "running";
   case "5":case "6":case "7":case "ended":case "finished":case "completed":return "ended";
   default:return "unknown";
  }
 }
 JSONObject normalize(JSONObject r){
  String state=activityPhase(r,System.currentTimeMillis());
  String status=pick(r,"statusText","activityStatusText","statusName","activityStatusName");
  if(status.isEmpty()||status.matches(".*报名(?:已)?(?:截止|结束).*")){
   switch(state){
    case "ended":status="已结束";break;
    case "open":status="报名中";break;
    case "running":status="进行中";break;
    case "soon":status="即将开始";break;
    default:if(status.isEmpty())status="状态待确认";
   }
  }
  String score=pick(r,"score","credit","creditScore");String name=pick(r,"activityName","name","title"),place=pick(r,"address","place","location","venue"),cat=pick(r,"catalog2name","categoryName");String mode=activityMode(r);String modeLabel=mode.equals("online")?"线上":mode.equals("offline")?"线下":"";long startAt=activityStartTime(r),endAt=activityEndTime(r),signupStartAt=activitySignupStart(r),signupEndAt=activitySignupEnd(r);String signupTime=pick(r,SIGNUP_RAW_KEYS);JSONObject item=MainActivity.obj("id",pick(r,"activityId","aid","id","activityid","actId"),"name",name.isEmpty()?"未命名活动":name,"state",state,"status",status,"time",pick(r,"activitytime","activityStartTime","startdateDate","startdate"),"place",place.isEmpty()?"地点见详情":place,"mode",mode,"mode_label",modeLabel,"start_at",startAt,"end_at",endAt,"signup_start_at",signupStartAt,"signup_end_at",signupEndAt,"signup_time",signupTime,"category",cat.isEmpty()?"校园活动":cat,"organizer",pick(r,"schoolname","organizer","createUnitName"),"score",score.isEmpty()?"—":score,"score_label","接口分值（含义待核实）","award",MainActivity.obj("state","unknown","label","待确认","evidence",new JSONArray(),"note","个人实得分以到账明细为准。"));JSONObject e=Enrollment.state(r);java.util.Iterator<String> it=e.keys();while(it.hasNext()){String k=it.next();if(k.equals("id"))continue;try{item.put(k,e.get(k));}catch(Exception ignored){}}return item;}
 JSONObject credits(Progress progress)throws Exception{
  progress.update("正在读取积分账户…");JSONArray accounts=call("/v3/user/mine_homepage",fields("page","1"),true).optJSONArray("accountList");JSONObject account=null;if(accounts!=null)for(int i=0;i<accounts.length();i++)if(accounts.getJSONObject(i).optString("accountTypeSchoolName").equals("积分")){account=accounts.getJSONObject(i);break;}if(account==null)throw new Failure("未找到名称为“积分”的账户，请核对学校账户名称。",false);String aid=pick(account,"accountId","id");if(aid.isEmpty())throw new Failure("账户未返回编号。",false);
  progress.update("正在读取积分分类…");JSONObject summary=call("/v3/user/account/summary",fields("accountId",aid),false);JSONArray source=summary.optJSONArray("qualityList"),categories=new JSONArray();if(source==null)throw new Failure("积分分类格式发生变化。",false);for(int i=0;i<source.length();i++){JSONObject x=source.getJSONObject(i);categories.put(MainActivity.obj("id",x.optString("tradeTypeId"),"name",x.optString("tradeTypeName"),"value",x.optString("number")));}
  LinkedHashMap<String,JSONObject> records=new LinkedHashMap<>();HashSet<String> seen=new HashSet<>();int declared=-1;boolean ended=false;
  for(int page=1;page<=500;page++){if(!valid()||Thread.currentThread().isInterrupted())throw new Failure("查询已取消，请重新登录。",true);progress.update("正在读取到账明细：第 "+page+" 页…");JSONObject d=call("/v2/user/my_scores_list",fields("accountId",aid,"page",String.valueOf(page)),false);JSONArray list=d.optJSONArray("list");if(list==null||!d.has("haveMore"))throw new Failure("到账明细格式发生变化。",false);if(d.has("total"))declared=d.optInt("total",-1);String fingerprint=list.toString();if(list.length()>0&&!seen.add(fingerprint))throw new Failure("明细分页重复，尚未核对完整。",false);
   for(int i=0;i<list.length();i++){JSONObject raw=list.getJSONObject(i);String id=pick(raw,"tradeId","id");if(id.isEmpty())throw new Failure("明细缺少记录编号。",false);BigDecimal amount=null;try{String text=raw.optString("send_money");if(!text.isEmpty())amount=new BigDecimal(text);if(amount!=null&&raw.optBoolean("isMinus"))amount=amount.abs().negate();}catch(Exception ignored){}String kind="unknown";if(amount!=null&&raw.optString("tradeStatus").equals("1"))kind=amount.signum()>0?"credit":amount.signum()<0?"debit":"zero";
    records.put(id,MainActivity.obj("id",id,"activity_id",pick(raw,"activityId"),"name",pick(raw,"outerName","tradeName"),"amount",amount==null?null:amount.toPlainString(),"kind",kind,"status_raw",raw.optString("tradeStatus"),"received_at",raw.optString("createTime"),"trade_time",raw.opt("tradeTime"),"category",raw.optString("catalogname1"),"subcategory",raw.optString("catalogname2"),"participation_time",raw.optString("activityJoinTime")));}
   if(!d.optBoolean("haveMore")){ended=true;break;}if(list.length()==0)throw new Failure("明细分页提前结束。",false);
  }
  if(!ended)throw new Failure("达到分页上限，明细尚未读完。",false);JSONArray receipts=new JSONArray();BigDecimal net=BigDecimal.ZERO;boolean complete=declared<0||declared==records.size();for(JSONObject r:records.values()){receipts.put(r);if(r.optString("kind").equals("unknown"))complete=false;else net=net.add(new BigDecimal(r.optString("amount")));}String total=summary.optString("accountMoney");try{complete=complete&&net.compareTo(new BigDecimal(total))==0;}catch(Exception e){complete=false;}
  return MainActivity.obj("receipts",receipts,"categories",categories,"total",total,"net",net.toPlainString(),"at",System.currentTimeMillis()/1000.0,"complete",complete,"source","到梦空间个人到账明细","coverage_note",complete?"":"明细合计与余额尚未核对一致，保留已查记录。");
 }
 JSONObject all(int page,String keyword)throws Exception{
  // /v2/activity/activities only accepts `page`; sending `keyword` triggers error 11002.
  JSONObject data=call("/v2/activity/activities",fields("page",String.valueOf(page)),true);
  JSONArray rows=data.optJSONArray("list");
  if(rows==null)rows=data.optJSONArray("rows");
  if(rows==null)throw new Failure("活动列表格式发生变化。",false);
  JSONArray items=new JSONArray();
  for(int i=0;i<rows.length();i++){
   JSONObject item=normalize(rows.getJSONObject(i));
   if(!item.optString("id").isEmpty())items.put(item);
  }
  String more=pick(data,"haveMore","hasMore").trim();
  boolean hasNext=rows.length()>0&&!"0".equals(more)&&!"false".equalsIgnoreCase(more);
  return MainActivity.obj("items",items,"page",page,"more",hasNext,"at",System.currentTimeMillis()/1000.0);
 }
 synchronized JSONObject enroll(String id,java.util.function.BooleanSupplier allowed)throws Exception{
  if(!valid())throw new Failure("登录已失效，请手动登录。",true);
  JSONObject raw=call("/v2/activity/detail",fields("activityId",id),false),state=Enrollment.state(raw);String action=state.optString("action");
  if(action.equals("joined"))return MainActivity.obj("state","joined","message","已报名，无需重复提交。");
  if(action.equals("watch")||action.equals("soon"))return MainActivity.obj("state","waiting","message",action.equals("watch")?"名额已满，继续等待空位。":"报名尚未开始。");
  if(!action.equals("signup"))return MainActivity.obj("state","paused","message",action.equals("restricted")?"当前账号不满足报名条件，请在官方 App 核对。":"当前无法确认可报名状态，已暂停。");
  JSONObject info=call("/v2/signup/info",fields("activityId",id),false);String data=Enrollment.form(info,profile.optString("name"));
  if(!allowed.getAsBoolean()||!valid())return MainActivity.obj("state","paused","message","监测已停止，未提交报名。");
  try{call("/v2/signup/submit",fields("activityId",id,"data",data,"remark","","useNumber","0","jPushId",new JSONObject(ua).optString("jPushId")),true);}
  catch(Failure e){if(e.code.equals("2000011"))return MainActivity.obj("state","joined","message","官方返回已报名。");if(e.code.isEmpty())throw new Failure("报名结果未确认，请先到官方 App 核对；不会自动重复提交。",false);throw e;}
  try{JSONObject check=call("/v2/activity/detail",fields("activityId",id),false);if(Enrollment.state(check).optString("action").equals("joined"))return MainActivity.obj("state","joined","message","报名成功，已回查确认。");}catch(Exception ignored){}
  return MainActivity.obj("state","submitted","message","官方已接收报名，尚未回查确认；请查看已报名活动或官方 App。");
 }

}
