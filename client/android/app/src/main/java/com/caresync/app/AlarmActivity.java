package com.caresync.app;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.core.content.ContextCompat;

public class AlarmActivity extends Activity {

    private TextView stepView;
    private TextView nameView;
    private TextView subView;
    private Button snoozeBtn;

    private final BroadcastReceiver stateReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (!AlarmService.ringing) {
                finish();
            } else {
                refresh();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Show over the lock screen and wake the screen up
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);

        if (!AlarmService.ringing) {
            finish();
            return;
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#0f766e"));
        root.setPadding(dp(24), dp(24), dp(24), dp(24));

        stepView = text("", 14, false);
        TextView title = text("Time for your medicine", 24, true);
        nameView = text("", 30, true);
        subView = text("", 18, false);

        root.addView(stepView);
        root.addView(title);
        root.addView(nameView);
        root.addView(subView);

        Button taken = button("I took it", "#16a34a");
        taken.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                send(AlarmService.ACTION_TAKEN);
            }
        });
        root.addView(taken, buttonParams(32));

        snoozeBtn = button("Snooze 5 min", "#334155");
        snoozeBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                send(AlarmService.ACTION_SNOOZE);
            }
        });
        root.addView(snoozeBtn, buttonParams(12));

        Button skip = button("Skip", "#334155");
        skip.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                send(AlarmService.ACTION_SKIP);
            }
        });
        root.addView(skip, buttonParams(12));

        setContentView(root);
        refresh();

        ContextCompat.registerReceiver(this, stateReceiver, new IntentFilter(AlarmService.BROADCAST_STATE), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private void refresh() {
        stepView.setText(AlarmService.currentStep);
        nameView.setText(AlarmService.currentName);
        subView.setText(AlarmService.currentSub);
        snoozeBtn.setVisibility(AlarmService.canSnooze ? View.VISIBLE : View.GONE);
    }

    private void send(String action) {
        Intent i = new Intent(this, AlarmService.class).setAction(action);
        startService(i);
        finish();
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density);
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(6), 0, dp(6));
        if (bold) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        return t;
    }

    private Button button(String label, String color) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(18);
        b.setTextColor(Color.WHITE);
        b.setBackgroundColor(Color.parseColor(color));
        return b;
    }

    private LinearLayout.LayoutParams buttonParams(int topMarginDp) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56));
        p.topMargin = dp(topMarginDp);
        return p;
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(stateReceiver);
        } catch (Exception e) {
            // not registered
        }
        super.onDestroy();
    }
}