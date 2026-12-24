package org.mariktech.client;
import android.app.*; import android.content.*; import android.os.*; import android.service.notification.*; import java.util.*;
public class RequestListener extends NotificationListenerService {
 static final String PKG="com.tailscale.ipn", RECEIVER="com.tailscale.ipn.IPNReceiver";
 public void onNotificationPosted(StatusBarNotification s){
  if(!"org.telegram.messenger".equals(s.getPackageName()) || s.isOngoing())return;
  if(System.currentTimeMillis()-s.getPostTime()>15000)return;
  String chat=getSharedPreferences("cfg",0).getString("chat",""); if(chat.isEmpty())return;
  Bundle b=s.getNotification().extras; CharSequence title=b.getCharSequence(Notification.EXTRA_TITLE); if(title==null||!chat.equals(title.toString()))return;
  CharSequence text=b.getCharSequence(Notification.EXTRA_TEXT); if(text==null)return;
  String cmd=text.toString().trim(); if(!cmd.equals("VPN ON")&&!cmd.equals("VPN OFF"))return;
  String token=s.getKey()+":"+s.getPostTime()+":"+cmd; android.content.SharedPreferences p=getSharedPreferences("cfg",0);
  if(token.equals(p.getString("last","")))return; p.edit().putString("last",token).apply();
  if(cmd.equals("VPN ON")){
   boolean sent=command(this,true); if(sent){AlarmManager a=(AlarmManager)getSystemService(ALARM_SERVICE); a.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,SystemClock.elapsedRealtime()+3600000,alarm(this));} notice(this,sent?"Запрос на включение VPN отправлен на 60 минут":"Tailscale не найден");
  } else {((AlarmManager)getSystemService(ALARM_SERVICE)).cancel(alarm(this)); notice(this,command(this,false)?"Запрос на выключение VPN отправлен":"Tailscale не найден");}
 }
 static PendingIntent alarm(Context c){return PendingIntent.getBroadcast(c,42,new Intent(c,StopReceiver.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 static boolean command(Context c,boolean on){try{Intent i=new Intent(on?"com.tailscale.ipn.CONNECT_VPN":"com.tailscale.ipn.DISCONNECT_VPN"); i.setClassName(PKG,RECEIVER); c.sendBroadcast(i); return true;}catch(Exception e){return false;}}
 static void notice(Context c,String msg){NotificationManager n=(NotificationManager)c.getSystemService(NOTIFICATION_SERVICE); if(Build.VERSION.SDK_INT>=26)n.createNotificationChannel(new NotificationChannel("requests","MarikTech VPN",NotificationManager.IMPORTANCE_DEFAULT)); Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,"requests"):new Notification.Builder(c); b.setSmallIcon(android.R.drawable.stat_notify_more).setContentTitle("MarikTech").setContentText(msg).setAutoCancel(true); try{n.notify(42,b.build());}catch(SecurityException ignored){}}
}