package io.github.alethea111.campusrecords;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** App-private AES-GCM ciphertext. The encryption key stays in Android Keystore. */
final class CredentialVault {
 private final String alias;
 private final SharedPreferences prefs;
 private final byte[] aad;
 CredentialVault(Context context){this(context,"encrypted_credentials","dream_query_credentials_v1","credentials.v1");}
 CredentialVault(Context context,String prefsName,String keyAlias,String suffix){alias=keyAlias;prefs=context.getSharedPreferences(prefsName,Context.MODE_PRIVATE);aad=(context.getPackageName()+"."+suffix).getBytes(java.nio.charset.StandardCharsets.UTF_8);}
 private SecretKey key(boolean create)throws Exception{
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(ks.containsAlias(alias))return (SecretKey)ks.getKey(alias,null);
  if(!create)throw new Exception("Saved key unavailable");
  KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
  g.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());return g.generateKey();
 }
 synchronized JSONObject load()throws Exception{
  String blob=prefs.getString("ciphertext",null);if(blob==null)return null;
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));c.updateAAD(aad);
  return new JSONObject(new String(c.doFinal(Base64.decode(blob,Base64.NO_WRAP)),java.nio.charset.StandardCharsets.UTF_8));
 }
 synchronized void save(String account,String password,boolean remember,boolean auto)throws Exception{
  if(!remember){clear();return;}
  JSONObject value=MainActivity.obj("account",account,"password",password,"auto_login",auto);
  store(value);
 }
 synchronized void store(JSONObject value)throws Exception{
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key(true));c.updateAAD(aad);byte[] encrypted=c.doFinal(value.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
  if(!prefs.edit().putString("ciphertext",Base64.encodeToString(encrypted,Base64.NO_WRAP)).putString("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)).putBoolean("paused",false).commit())throw new Exception("Save failed");
 }
 synchronized void pause(){prefs.edit().putBoolean("paused",true).apply();}
 synchronized JSONObject status(){
  try{JSONObject saved=load();if(saved==null)return MainActivity.obj("has_password",false,"remember",true,"auto_login",true,"auto_eligible",false);
   return MainActivity.obj("account",saved.optString("account"),"has_password",true,"remember",true,"auto_login",saved.optBoolean("auto_login"),"auto_eligible",saved.optBoolean("auto_login")&&!prefs.getBoolean("paused",false));
  }catch(Exception e){clear();return MainActivity.obj("has_password",false,"remember",true,"auto_login",true,"auto_eligible",false,"warning","保存的登录信息已失效，请重新输入。");}
 }
 synchronized boolean clear(){boolean ok=prefs.edit().clear().commit();try{KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);if(ks.containsAlias(alias))ks.deleteEntry(alias);return ok&&!ks.containsAlias(alias);}catch(Exception ignored){return false;}}
}
