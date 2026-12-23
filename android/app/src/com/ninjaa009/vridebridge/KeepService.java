package com.ninjaa009.vridebridge;

import android.app.*;
import android.content.*;
import android.os.*;

/** Keeps the bridge sending when the screen is off or another app, such as the browser, is in front. */
public final class KeepService extends Service {
    private PowerManager.WakeLock wake;

    static void set(Context c, boolean on) {
        Intent i = new Intent(c, KeepService.class);
        if (!on) c.stopService(i);
        else if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager m = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            m.createNotificationChannel(new NotificationChannel("on", "กำลังส่งค่า", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "on");
        } else b = new Notification.Builder(this);
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        startForeground(1, b.setSmallIcon(R.drawable.ic_stat).setContentTitle("VRide Bridge กำลังส่งค่า").setContentText("แตะเพื่อเปิด")
                .setContentIntent(open).setOngoing(true).build());
        if (wake == null) {
            wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vride:bridge");
            wake.acquire(6 * 3600 * 1000L);
        }
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        if (wake != null && wake.isHeld()) wake.release();
        wake = null;
        super.onDestroy();
    }

    /** Swiped away from the recent list: stop for real instead of sending unseen. */
    @Override public void onTaskRemoved(Intent i) { Bridge.get(this).stop(); stopSelf(); }
}
