package io.github.alethea111.campusrecords;
import org.json.*;
/** Strictly distinguishes remaining capacity, admission permission and manual prerequisites. */
final class Enrollment {
 static boolean yes(Object v){return v!=null&&(v.equals(Boolean.TRUE)||"1".equals(String.valueOf(v))||"true".equalsIgnoreCase(String.valueOf(v)));}
 static int integer(JSONObject d,String... keys){String s=Api.pick(d,keys);try{return Integer.parseInt(s);}catch(Exception e){return -2;}}
 static JSONObject state(JSONObject d){
  String id=Api.pick(d,"activityId","aid","id"),sid=Api.pick(d,"signUpId","signupId");boolean joined=!sid.isEmpty()&&!sid.equals("0")&&!sid.equals("null");
  int capacity=integer(d,"joinmaxnum","joinMaxNum","activityMaxNum","maxNum","limitNum","personNum"),used=integer(d,"joinNum","joinUserNum","enrollNum","signupNum","joinCount","alreadyJoinNum");
  int left=capacity==0||capacity==-1?-1:capacity>0&&used>=0?Math.max(0,capacity-used):-2;
  if("不限".equals(Api.pick(d,"joinmaxnum","joinMaxNum")))left=-1;
  String phase=Api.pick(d,"status","activityStatus"),action="unknown";
  if(joined)action="joined";else if(phase.equals("1")||phase.equals("2"))action="soon";else if(java.util.Arrays.asList("4","5","6","7").contains(phase))action="closed";else if(phase.equals("3")){if(left==0)action="watch";else if((left>0||left==-1)&&yes(d.opt("canJoin")))action="signup";else if(d.has("canJoin")&&!yes(d.opt("canJoin")))action="restricted";}
  return MainActivity.obj("id",id,"remaining",left,"action",action,"enrollment_label",joined?"已报名":left==-1?"名额不限":left>=0?"剩余 "+left+" 个名额":"名额待核实");
 }
 static String form(JSONObject info,String name)throws Exception{
  java.util.Iterator<String> it=info.keys();while(it.hasNext()){String k=it.next();Object v=info.opt(k);String lower=k.toLowerCase(java.util.Locale.ROOT);if((lower.contains("captcha")||lower.contains("verify"))&&v!=null&&v!=JSONObject.NULL&&!"".equals(v.toString())&&!"0".equals(v.toString())&&!"false".equalsIgnoreCase(v.toString()))throw new Api.Failure("活动需要验证码，请到官方 App 完成报名。",false);}
  if(info.optString("joinTip").contains("验证码"))throw new Api.Failure("活动需要验证码，请到官方 App 完成报名。",false);
  JSONObject node=info.optJSONObject("data");if(node!=null){java.util.Iterator<String> nested=node.keys();while(nested.hasNext()){String k=nested.next(),lower=k.toLowerCase(java.util.Locale.ROOT);Object v=node.opt(k);if((lower.contains("captcha")||lower.contains("verify"))&&v!=null&&v!=JSONObject.NULL&&!v.toString().isEmpty()&&!"0".equals(v.toString())&&!"false".equalsIgnoreCase(v.toString()))throw new Api.Failure("活动需要验证码，请到官方 App 完成报名。",false);}}if(node==null)node=info;JSONArray list=null;
  for(String k:new String[]{"list","fields","formList","items","data"})if(node.optJSONArray(k)!=null){list=node.getJSONArray(k);break;}
  JSONArray out=new JSONArray();if(list==null){if(node.has("form")||node.has("formData")||node.has("fieldList"))throw new Api.Failure("活动表单格式尚未支持，请到官方 App 完成报名。",false);return "[]";}
  for(int i=0;i<list.length();i++){JSONObject f=list.getJSONObject(i);String title=f.optString("title"),value=java.util.Arrays.asList("姓名","学生姓名","真实姓名").contains(title)?name:"";if(yes(f.opt("notNull"))&&value.isEmpty())throw new Api.Failure("报名需要填写“"+title+"”，请到官方 App 完成。",false);out.put(MainActivity.obj("key",f.has("key")?f.opt("key"):"","fullid",f.optString("fullid"),"title",title,"content",value,"conent",value,"notNull",f.optString("notNull","false"),"notList",f.optString("notList","false"),"system",f.has("system")?f.opt("system"):0));}return out.toString();
 }
}
