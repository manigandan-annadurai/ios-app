package com.example.ledgerly;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.util.WebColor;
import java.io.InputStream;
import java.io.OutputStream;

/** The Android side of what the shared screens cannot do from a web page. The iPhone has the same calls in LedgerlyPlugin.swift. */
@CapacitorPlugin(name = "Ledgerly", permissions = @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }))
public class LedgerlyPlugin extends Plugin {
    private static final String PREFERENCES = "preferences";
    private static final String PAYMENT = "payment";
    private static final String GOOGLE_PAY = "com.google.android.apps.nbu.paisa.user";
    private static final int PAY_CODE = 4021;

    static SharedPreferences store(Context context) { return context.getSharedPreferences("ledgerly", Context.MODE_PRIVATE); }
    private SharedPreferences store() { return store(getContext()); }
    private MainActivity page() { return (MainActivity) getActivity(); }

    @PluginMethod
    public void getState(PluginCall call) {
        JSObject state = new JSObject();
        state.put("checkBackup", page().asked("checkBackup"));
        state.put("lockOn", store().getBoolean(AppLock.KEY, false));
        state.put("lockMethod", AppLock.method(getContext()));
        state.put("preferences", store().getString(PREFERENCES, "{}"));
        state.put("payment", store().getString(PAYMENT, ""));
        call.resolve(state);
    }

    @PluginMethod
    public void setPreferences(PluginCall call) {
        store().edit().putString(PREFERENCES, call.getString("value", "{}")).apply();
        call.resolve();
    }

    /** Turning the lock on or off always asks first, so nobody else can change it. */
    @PluginMethod
    public void setLock(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            if (on && AppLock.method(getContext()).isEmpty()) {
                call.reject("Set a screen lock on this phone first. You can do that in the Settings app, under Security.");
                return;
            }
            page().lock().confirm(on ? "Turn on the lock for MG Wallet" : "Turn off the lock for MG Wallet", (passed, refused) -> {
                if (passed) page().lock().set(on);
                JSObject answer = new JSObject();
                answer.put("lockOn", page().lock().isOn());
                call.resolve(answer);
            });
        });
    }

    @PluginMethod
    public void updateWidget(PluginCall call) {
        String figures = call.getData().toString();
        if (!figures.equals(store().getString(FiguresWidget.KEY, null))) {
            store().edit().putString(FiguresWidget.KEY, figures).commit();
            FiguresWidget.refresh(getContext());
        }
        call.resolve();
    }

    /** Shows the camera and answers with the text of the first QR code, or with nothing if the person closes it. */
    @PluginMethod
    public void scan(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) openScanner(call);
        else requestPermissionForAlias("camera", call, "cameraAnswered");
    }

    @PermissionCallback
    private void cameraAnswered(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) openScanner(call);
        else call.reject("The camera is off for MG Wallet. Turn it on in your phone's Settings app, under Apps, MG Wallet, Permissions.");
    }

    private void openScanner(PluginCall call) {
        getActivity().runOnUiThread(() -> new ScannerView(page(), text -> {
            JSObject answer = new JSObject();
            if (text == null) answer.put("cancelled", true); else answer.put("text", text);
            call.resolve(answer);
        }).open());
    }

    /** With a UPI ID to copy, Google Pay opens at its own start and knows nothing of this payment. */
    private void openGooglePay(String query, String copied) {
        if (copied == null) {
            // Payment apps expect to be opened this way, although the answer is not used.
            getActivity().startActivityForResult(new Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay?" + query)).setPackage(GOOGLE_PAY), PAY_CODE);
            return;
        }
        Intent open = getContext().getPackageManager().getLaunchIntentForPackage(GOOGLE_PAY);
        if (open == null) throw new ActivityNotFoundException();
        getContext().getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("UPI ID", copied));
        getActivity().startActivity(open);
    }

    /**
     * Opens Google Pay with the details filled in, or with only the UPI ID copied. Its answer cannot be relied on, so the payment is kept until the person says how it ended.
     */
    @PluginMethod
    public void pay(PluginCall call) {
        String query = call.getString("query"), copied = call.getString("copy"), payment = call.getString("payment");
        if ((query == null && copied == null) || payment == null) {
            call.reject("This code could not be opened. Try scanning it in Google Pay.");
            return;
        }
        getActivity().runOnUiThread(() -> {
            store().edit().putString(PAYMENT, payment).commit();
            try {
                openGooglePay(query, copied);
                page().lock().expectNoReturn();
                call.resolve();
            } catch (ActivityNotFoundException | SecurityException missing) {
                store().edit().remove(PAYMENT).commit();
                call.reject("Google Pay did not open. Check that it is installed, then try again.");
            }
        });
    }

    @PluginMethod
    public void clearPayment(PluginCall call) {
        store().edit().remove(PAYMENT).commit();
        call.resolve();
    }

    /** Asks where to keep a file, such as Downloads or Google Drive, and copies it there. */
    @PluginMethod
    public void saveFile(PluginCall call) {
        Intent choose = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream")).putExtra(Intent.EXTRA_TITLE, call.getString("name", "MG Wallet"));
        try {
            startActivityForResult(call, choose, "placeChosen");
        } catch (ActivityNotFoundException missing) {
            call.reject("This phone has no app for saving files.");
        }
    }

    @ActivityCallback
    private void placeChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri place = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || place == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        new Thread(() -> {
            var files = getContext().getContentResolver();
            try (InputStream from = files.openInputStream(Uri.parse(call.getString("uri"))); OutputStream to = files.openOutputStream(place, "wt")) {
                byte[] part = new byte[65536];
                for (int size; (size = from.read(part)) > 0; ) to.write(part, 0, size);
                to.flush();
            } catch (Exception problem) {
                // Half a backup is worse than none.
                try { DocumentsContract.deleteDocument(files, place); } catch (Exception ignored) { }
                call.reject("The file could not be saved there. Try another place.");
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        }).start();
    }

    /**
     * The page now shows its own copy of the splash, so the launch picture can go.
     * Afterwards the web view takes the app's background, which shows behind the keyboard.
     */
    @PluginMethod
    public void ready(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String color = call.getString("color", "");
            if (!color.isEmpty()) getBridge().getWebView().setBackgroundColor(WebColor.parseColor(color));
            page().hidePicture();
            call.resolve();
        });
    }

    /** The status and navigation bars follow the app's own theme, which can differ from the phone's. */
    @PluginMethod
    public void setBars(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            boolean dark = call.getBoolean("dark", false);
            String color = call.getString("color", "#10483d");
            page().setBars(!call.getBoolean("darkTop", dark), !dark, WebColor.parseColor(call.getString("topColor", color)), WebColor.parseColor(color));
            call.resolve();
        });
    }

    /** Answers when the lock is open, or at once without one. */
    @PluginMethod
    public void unlocked(PluginCall call) {
        getActivity().runOnUiThread(() -> page().lock().whenUnlocked(call::resolve));
    }

    @PluginMethod
    public void reset(PluginCall call) {
        store().edit().remove(PREFERENCES).remove(PAYMENT).remove(FiguresWidget.KEY).commit();
        FiguresWidget.refresh(getContext());
        getActivity().runOnUiThread(() -> {
            page().lock().set(false);
            call.resolve();
        });
    }
}
