package org.mariktech.client;
import android.app.*;import android.content.*;import android.os.*;import org.json.JSONObject;import java.net.*;import java.io.*;import java.util.concurrent.atomic.AtomicBoolean;
public class MonitorService extends Service {
 static final String PKG="com.tailscale.ipn",RECEIVER="com.tailscale.ipn.IPNReceiver";private final AtomicBoolean running=new AtomicBoolean(false);
 static String topic(Context c){return c.getSharedPreferences("cfg",0).getString("topic","");}
 static boolean valid(String s){return s.matches("marik-[0-9a-f]{48}");}
 public int onStartCommand(Intent i,int flags,int id){channel(this);Notification.Builder b=builder(this).setContentTitle("MarikTech — ожидание запросов").setContentText("Ожидание запросов подключения, VPN может быть выключен").setOngoing(true);startForeground(7,b.build());String s=topic(this);if(!valid(s)){stopSelf();return START_NOT_STICKY;}if(running.compareAndSet(false,true))new Thread(()->poll(s)).start();return START_NOT_STICKY;}
 void poll(String s){java.util.Set<String> seen=new java.util.HashSet<>();while(running.get()){Control.poll(this,true,new Control.Callback(){public void event(JSONObject j){if(seen.add(j.optString("eventId")))notice(MonitorService.this,"Новый запрос от "+j.optString("name","устройства")+". Откройте панель управления.");}public void error(String e){}});try{Thread.sleep(25000);}catch(InterruptedException e){break;}}}
 static PendingIntent alarm(Context c){return PendingIntent.getBroadcast(c,42,new Intent(c,StopReceiver.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 static boolean command(Context c,boolean on){try{Intent i=new Intent(on?"com.tailscale.ipn.CONNECT_VPN":"com.tailscale.ipn.DISCONNECT_VPN");i.setClassName(PKG,RECEIVER);c.sendBroadcast(i);return true;}catch(Exception e){return false;}}
 static void channel(Context c){if(Build.VERSION.SDK_INT>=26){NotificationManager n=(NotificationManager)c.getSystemService(NOTIFICATION_SERVICE);n.createNotificationChannel(new NotificationChannel("requests","MarikTech VPN",NotificationManager.IMPORTANCE_DEFAULT));}}
 static Notification.Builder builder(Context c){return (Build.VERSION.SDK_INT>=26?new Notification.Builder(c,"requests"):new Notification.Builder(c)).setSmallIcon(android.R.drawable.stat_notify_more);}
 static void notice(Context c,String msg){channel(c);try{((NotificationManager)c.getSystemService(NOTIFICATION_SERVICE)).notify(42,builder(c).setContentTitle("MarikTech").setContentText(msg).setStyle(new Notification.BigTextStyle().bigText(msg)).setAutoCancel(true).build());}catch(SecurityException ignored){}}
 public void onDestroy(){running.set(false);super.onDestroy();}
 public void onTimeout(int startId,int fgsType){running.set(false);stopSelf(startId);}
 public IBinder onBind(Intent i){return null;}
}