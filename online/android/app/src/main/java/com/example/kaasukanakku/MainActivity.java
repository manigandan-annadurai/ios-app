package com.example.kaasukanakku;

import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.widget.FrameLayout;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private LaunchPicture picture;
    private Runnable bars; // the colours of the bars, as the page last asked for them

    @Override
    protected void onCreate(Bundle state) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(PhonePlugin.class);
        super.onCreate(state);
        EdgeToEdge.enable(this);
        if (bridge == null) return; // no web view on this phone, Capacitor says so on screen
        // The page is blank until it loads. This picture stays on top so nothing blinks.
        picture = new LaunchPicture(this);
        cover().addView(picture);
        // Capacitor picks the bar colours a moment after it starts. The green needs light ones.
        getWindow().getDecorView().post(() -> lightBars(false, false));
    }

    private FrameLayout cover() { return findViewById(android.R.id.content); }

    /** Used only by the GitHub build, on a simulated phone. */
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
}
