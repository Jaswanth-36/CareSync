package com.caresync.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

public class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        // The app is on screen: the in-app alarm screen handles this ring.
        if (MainActivity.inForeground) return;

        Intent svc = new Intent(context, AlarmService.class);
        svc.setAction(AlarmService.ACTION_RING);
        svc.putExtras(intent);
        ContextCompat.startForegroundService(context, svc);
    }
}