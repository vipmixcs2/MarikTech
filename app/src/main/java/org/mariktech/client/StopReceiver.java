package org.mariktech.client;
import android.content.*;
public class StopReceiver extends BroadcastReceiver { public void onReceive(Context c,Intent i){RequestListener.notice(c,RequestListener.command(c,false)?"Запрос на выключение VPN по таймеру отправлен":"Не удалось отправить запрос Tailscale");} }