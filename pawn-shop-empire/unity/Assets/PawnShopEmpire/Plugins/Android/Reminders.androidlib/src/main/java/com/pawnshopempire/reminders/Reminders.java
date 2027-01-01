package com.pawnshopempire.reminders;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Up to three planned messages. Uses the phone's ordinary alarm, which may come some minutes late and needs no special permission. */
public final class Reminders extends BroadcastReceiver {
    private static final String CHANNEL = "reminders";
    private static final int COUNT = 3;

    public static boolean allowed(Context c) { return manager(c).areNotificationsEnabled(); }

    public static void add(Context c, int id, long atMillis, String title, String body) {
        Intent i = intent(c, id).putExtra("id", id).putExtra("title", title).putExtra("body", body);
        alarm(c).set(AlarmManager.RTC_WAKEUP, atMillis, PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }

    /** Takes back what is planned and removes what is on the screen. */
    public static void clear(Context c) {
        for (int id = 1; id <= COUNT; id++) {
            PendingIntent p = PendingIntent.getBroadcast(c, id, intent(c, id), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
            if (p == null) continue;
            alarm(c).cancel(p);
            p.cancel();
        }
        manager(c).cancelAll();
    }

    @Override public void onReceive(Context c, Intent i) {
        NotificationManager m = manager(c);
        // Channel names are shown in the phone's settings. The app's own name needs no translation.
        m.createNotificationChannel(new NotificationChannel(CHANNEL, c.getApplicationInfo().loadLabel(c.getPackageManager()), NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        int icon = c.getResources().getIdentifier("pse_bell", "drawable", c.getPackageName());
        m.notify(i.getIntExtra("id", 1), new Notification.Builder(c, CHANNEL)
            .setSmallIcon(icon != 0 ? icon : c.getApplicationInfo().icon)
            .setColor(0xFFE3AD4C)
            .setContentTitle(i.getStringExtra("title"))
            .setContentText(i.getStringExtra("body"))
            .setContentIntent(open == null ? null : PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
            .build());
    }

    private static Intent intent(Context c, int id) { return new Intent(c, Reminders.class).setAction("remind." + id); }
    private static AlarmManager alarm(Context c) { return (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); }
    private static NotificationManager manager(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }
}
