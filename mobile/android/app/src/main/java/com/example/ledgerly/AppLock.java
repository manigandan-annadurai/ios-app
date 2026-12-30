package com.example.ledgerly;

import android.app.KeyguardManager;
import android.content.Context;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import androidx.activity.OnBackPressedCallback;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import java.util.ArrayList;
import java.util.List;

/** Covers the whole app until the person passes their fingerprint, face or the phone's own screen lock. */
final class AppLock {
    static final String KEY = "appLock";
    private static final int CHECKS = BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
    private static final long RETURN_WITHIN = 120_000;

    interface Answer { void done(boolean passed, boolean refused); }

    private final MainActivity page;
    private final List<Runnable> waiting = new ArrayList<>();
    private boolean locked, asking, leftWhileAsking, shouldAsk, opened;
    private long returnBy;
    private View cover;
    // Back leaves the app instead of moving the hidden page.
    private final OnBackPressedCallback back = new OnBackPressedCallback(false) {
        @Override public void handleOnBackPressed() { page.moveTaskToBack(true); }
    };

    AppLock(MainActivity page) { this.page = page; }

    boolean isOn() { return LedgerlyPlugin.store(page).getBoolean(KEY, false); }

    void start() {
        page.getOnBackPressedDispatcher().addCallback(page, back);
        locked = shouldAsk = isOn();
        if (locked) cover();
        hideFromRecents(locked);
    }

    void set(boolean on) {
        LedgerlyPlugin.store(page).edit().putBoolean(KEY, on).apply();
        hideFromRecents(on);
        if (!on) { locked = false; uncover(); tellWaiting(0); }
    }

    /** Runs at once when nothing is locked. The page waits for this, so its opening animation is not played behind the lock. */
    void whenUnlocked(Runnable done) {
        waiting.add(done);
        if (!locked) tellWaiting(0);
    }

    /** Android's own box is still on screen for a moment after the answer. After two seconds this goes on anyway. */
    private void tellWaiting(int tries) {
        if (waiting.isEmpty() || locked) return;
        if (!page.hasWindowFocus() && tries < 20) {
            page.getWindow().getDecorView().postDelayed(() -> tellWaiting(tries + 1), 100);
            return;
        }
        opened = true;
        List<Runnable> list = new ArrayList<>(waiting);
        waiting.clear();
        for (Runnable done : list) done.run();
    }

    /** The app itself is opening the camera or a file picker. Coming back within two minutes does not lock. */
    void expectReturn() { returnBy = SystemClock.elapsedRealtime() + RETURN_WITHIN; }
    void expectNoReturn() { returnBy = 0; }

    void left() {
        if (!isOn()) return;
        if (asking) { leftWhileAsking = true; return; }
        if (SystemClock.elapsedRealtime() < returnBy) return;
        close();
    }

    void cameBack() {
        if (returnBy != 0 && SystemClock.elapsedRealtime() >= returnBy && isOn()) close();
        returnBy = 0;
        if (locked && shouldAsk) ask();
    }

    private void close() {
        locked = shouldAsk = true;
        cover();
    }

    private void ask() {
        if (!locked || asking) return;
        shouldAsk = false;
        confirm("Unlock MG Wallet", (passed, refused) -> {
            if (!passed) {
                // Android drops the question when the app is left. Then it asks again on return. The Unlock button always works too.
                if (!refused) shouldAsk = true;
                return;
            }
            locked = false;
            uncover();
            tellWaiting(0);
        });
    }

    /** "fingerprint or face", "passcode", or nothing when the phone has no screen lock, because then nothing can be locked. */
    static String method(Context context) {
        if (!context.getSystemService(KeyguardManager.class).isDeviceSecure()) return "";
        boolean body = BiometricManager.from(context).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS;
        return body ? "fingerprint or face" : "passcode";
    }

    void confirm(String title, Answer answer) {
        // Without a screen lock the phone cannot check anyone. Staying locked would lose the data for good.
        if (method(page).isEmpty()) { answer.done(true, false); return; }
        if (asking) { answer.done(false, true); return; }
        asking = true;
        leftWhileAsking = false;
        Log.i("ledgerly:lock", "asking");
        BiometricPrompt prompt = new BiometricPrompt(page, ContextCompat.getMainExecutor(page), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) { finish(true, false); }
            @Override public void onAuthenticationError(int code, CharSequence text) { finish(false, code != BiometricPrompt.ERROR_CANCELED); }

            private void finish(boolean passed, boolean refused) {
                asking = false;
                Log.i("ledgerly:lock", "answered " + passed);
                if (!passed && leftWhileAsking && isOn()) close();
                answer.done(passed, refused);
            }
        });
        prompt.authenticate(new BiometricPrompt.PromptInfo.Builder().setTitle(title).setAllowedAuthenticators(CHECKS).build());
    }

    private void hideFromRecents(boolean hide) {
        if (Build.VERSION.SDK_INT >= 33) page.setRecentsScreenshotEnabled(!hide);
        else if (hide) page.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else page.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private void cover() {
        if (cover != null) return;
        WindowCompat.getInsetsController(page.getWindow(), page.getWindow().getDecorView()).hide(WindowInsetsCompat.Type.ime());
        // At the start only the faint track shows, and the page draws the ring after the unlock. Later the ring is complete.
        LaunchPicture picture = new LaunchPicture(page, opened);
        picture.setContentDescription(page.getString(R.string.locked));
        Button unlock = new Button(page);
        unlock.setText(R.string.unlock);
        unlock.setAllCaps(false);
        unlock.setTextSize(17);
        unlock.setTextColor(page.getColor(R.color.mint_ink));
        unlock.setBackgroundResource(R.drawable.mint_button);
        unlock.setStateListAnimator(null);
        unlock.setOnClickListener(v -> ask());
        FrameLayout.LayoutParams at = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, picture.dp(54), Gravity.BOTTOM);
        at.setMargins(picture.dp(44), 0, picture.dp(44), picture.dp(72));
        picture.addView(unlock, at);
        page.getBridge().getWebView().setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        page.cover().addView(picture);
        cover = picture;
        back.setEnabled(true);
    }

    private void uncover() {
        if (cover == null) return;
        View old = cover;
        cover = null;
        back.setEnabled(false);
        page.getBridge().getWebView().setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        old.animate().alpha(0).setDuration(250).withEndAction(() -> page.cover().removeView(old));
    }
}
