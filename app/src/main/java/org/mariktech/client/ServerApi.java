package org.mariktech.client;
import android.content.Context;
import org.json.*;
import java.net.*;
import java.io.*;
public final class ServerApi {
 public interface Callback {void done(JSONObject result,String error);}
 static void call(String base,String path,String method,String token,JSONObject data,Callback cb){new Thread(()->{try{
 URL u=new URL(base+path);if(!"https".equals(u.getProtocol())||u.getHost()==null||u.getUserInfo()!=null)throw new IOException("Требуется HTTPS адрес сервера");
 HttpURLConnection c=(HttpURLConnection)u.openConnection();try{c.setConnectTimeout(12000);c.setReadTimeout(15000);c.setInstanceFollowRedirects(false);c.setRequestMethod(method);if(token!=null&&!token.isEmpty())c.setRequestProperty("Authorization","Bearer "+token);
 if(data!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");try(OutputStream out=c.getOutputStream()){out.write(data.toString().getBytes("UTF-8"));}}
 int code=c.getResponseCode();InputStream stream=code>=200&&code<300?c.getInputStream():c.getErrorStream();StringBuilder s=new StringBuilder();if(stream!=null)try(BufferedReader br=new BufferedReader(new InputStreamReader(stream,"UTF-8"))){String line;while((line=br.readLine())!=null)s.append(line);}
 JSONObject j=new JSONObject(s.toString());if(code<200||code>=300)throw new IOException("HTTP "+code+": "+j.optString("error","ошибка"));cb.done(j,null);
 }finally{c.disconnect();}
 }catch(Exception e){cb.done(null,e.getMessage());}}).start();}
 static JSONObject obj(String... args){JSONObject j=new JSONObject();try{for(int i=0;i<args.length;i+=2)j.put(args[i],args[i+1]);}catch(Exception e){throw new IllegalArgumentException(e);}return j;}
}
