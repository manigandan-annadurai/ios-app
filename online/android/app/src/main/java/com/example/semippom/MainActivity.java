package com.example.semippom;

import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.widget.FrameLayout;
import androidx.activity.EdgeToEdge;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {
    private LaunchPicture picture;
    private AppLock lock;
    private long startedAt; // 0 while the app is not on screen
    private boolean goBack;
    private boolean closing; // opened only by Skip, so nothing is loaded
    private Runnable bars; // the colours of the bars, as the page last asked for them

    @Override
    protected void onCreate(Bundle state) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(PhonePlugin.class);
        closing = skipped(getIntent());
        super.onCreate(state);
        if (closing) { finishAndRemoveTask(); return; }
        EdgeToEdge.enable(this);
        if (bridge == null) return; // no web view on this phone, Capacitor says so on screen
        // The page is blank until it loads. This picture stays on top so nothing blinks.
        picture = new LaunchPicture(this);
        cover().addView(picture);
        if (asked("appLock")) PhonePlugin.store(this).edit().putBoolean(AppLock.KEY, true).commit();
        lock = new AppLock(this);
        lock.start();
        // Capacitor picks the bar colours a moment after it starts. The green needs light ones.
        getWindow().getDecorView().post(() -> lightBars(false, false));
        if (asked("showWidget")) showWidget();
        emptyPhotos();
    }

    // Capacitor calls these two while it starts. They take seconds on a slow phone, and Skip needs neither.
    @Override
    public void setContentView(int layout) { if (!closing) super.setContentView(layout); }
    @Override
    protected void load() { if (!closing) super.load(); }

    /** Draws the widget as the Home Screen would, which refuses anything it does not allow. */
    private void showWidget() {
        FrameLayout place = new FrameLayout(this);
        place.setBackgroundColor(0xFF777777);
        place.addView(FiguresWidget.draw(this).apply(getApplicationContext(), place), new FrameLayout.LayoutParams(picture.dp(320), picture.dp(130), Gravity.CENTER));
        cover().addView(place);
        Log.i("semippom:widget", "drawn");
    }

    /** The Skip button of a meal reminder. Buttons always open the app, so this closes the reminder and the app steps back. */
    private boolean skipped(Intent intent) {
        if (intent == null || !"skip".equals(intent.getStringExtra("LocalNotificationUserAction"))) return false;
        NotificationManagerCompat.from(this).cancel(intent.getIntExtra("LocalNotificationId", 0));
        return true;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        if (!skipped(intent)) { super.onNewIntent(intent); return; }
        // Someone who is using the app stays in it.
        goBack = startedAt == 0 || SystemClock.elapsedRealtime() - startedAt < 1000;
    }

    @Override
    public void onStart() {
        super.onStart();
        startedAt = SystemClock.elapsedRealtime();
    }

    AppLock lock() { return lock; }
    FrameLayout cover() { return findViewById(android.R.id.content); }

    /** Extras used only by the GitHub build, on a simulated phone. A released app ignores them. */
    boolean asked(String extra) {
        return (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0 && getIntent().getBooleanExtra(extra, false);
    }

    /** Which part of src/device/check.js to run. Used only by the GitHub build too. */
    String checkPart() {
        String part = getIntent().getStringExtra("check");
        return part != null && (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0 ? part : "";
    }

    /** Text and colours of the status and navigation bars, all in one frame. */
    void setBars(boolean lightTop, boolean lightPage, int top, int page) {
        bars = () -> {
            lightBars(lightTop, lightPage);
            // Seen only where the page does not reach behind the bars. The page covers the middle, where one colour turns into the other.
            getWindow().getDecorView().setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[] { top, top, page, page }));
        };
        bars.run();
    }

    /** Capacitor sets its own bar colours a moment after the phone is turned or changes its theme. These come after it. */
    @Override
    public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        if (bars != null) getWindow().getDecorView().post(() -> bars.run());
    }

    private void lightBars(boolean lightTop, boolean lightPage) {
        var bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(lightTop);
        bars.setAppearanceLightNavigationBars(lightPage);
    }

    void hidePicture() {
        if (picture != null) cover().removeView(picture);
        picture = null;
    }

    /** The camera leaves the full photo behind. A smaller copy goes to the account, so this one is not needed. */
    private void emptyPhotos() {
        File folder = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        File[] files = folder == null ? null : folder.listFiles();
        if (files != null) for (File file : files) file.delete();
    }

    /** The camera and the file picker are other apps, but choosing a photo is not leaving. */
    @Override
    public void startActivityForResult(Intent intent, int code, Bundle options) {
        if (lock != null) lock.expectReturn();
        super.startActivityForResult(intent, code, options);
    }

    @Override
    protected void onPostResume() {
        super.onPostResume();
        if (goBack) { goBack = false; moveTaskToBack(true); return; }
        if (lock != null) lock.cameBack();
    }

    @Override
    public void onStop() {
        super.onStop();
        startedAt = 0;
        if (lock != null) lock.left();
    }
}
