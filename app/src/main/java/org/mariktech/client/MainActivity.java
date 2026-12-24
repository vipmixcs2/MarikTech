package org.mariktech.client;
import android.app.*; import android.os.*; import android.content.*; import android.graphics.Color; import android.provider.Settings; import android.widget.*;
public class MainActivity extends Activity {
 public void onCreate(Bundle b){super.onCreate(b); LinearLayout l=new LinearLayout(this); l.setOrientation(1); l.setPadding(32,64,32,32); l.setBackgroundColor(Color.rgb(20,25,32)); setContentView(l);
 TextView t=new TextView(this); t.setText("MarikTech\nСемейный VPN по запросу"); t.setTextSize(26); t.setTextColor(Color.WHITE); l.addView(t);
 TextView d=new TextView(this); d.setText("\nУкажи точное имя личного чата в Telegram. Только новые сообщения VPN ON / VPN OFF из этого чата. Включение на 60 минут. Установи и авторизуй Tailscale отдельно. Не используй секретный чат для этой функции."); d.setTextColor(Color.WHITE); d.setTextSize(17); l.addView(d);
 EditText e=new EditText(this); e.setSingleLine(true); e.setTextColor(Color.WHITE); e.setHintTextColor(Color.LTGRAY); e.setHint("Имя личного чата"); e.setText(getSharedPreferences("cfg",0).getString("chat","")); l.addView(e);
 Button save=new Button(this); save.setText("Сохранить имя чата"); l.addView(save); save.setOnClickListener(v->{String s=e.getText().toString().trim(); if(!s.isEmpty()){getSharedPreferences("cfg",0).edit().putString("chat",s).apply(); Toast.makeText(this,"Сохранено",Toast.LENGTH_SHORT).show();}});
 Button access=new Button(this); access.setText("Разрешить доступ к уведомлениям"); l.addView(access); access.setOnClickListener(v->startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
 Button open=new Button(this); open.setText("Открыть Tailscale"); l.addView(open); open.setOnClickListener(v->{Intent i=getPackageManager().getLaunchIntentForPackage("com.tailscale.ipn"); if(i!=null)startActivity(i); else Toast.makeText(this,"Установи Tailscale",Toast.LENGTH_LONG).show();});
 if(Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},1);
 }
}