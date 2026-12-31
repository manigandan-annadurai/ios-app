package com.example.semippom;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.util.WebColor;
import java.io.InputStream;
import java.io.OutputStream;

/** What the shared screens cannot do from a web page. It carries the name that the shared code in mobile/src/device asks for. */
@CapacitorPlugin(name = "Ledgerly")
public class PhonePlugin extends Plugin {
    private Vault vault;

    @Override
    public void load() { vault = new Vault(getContext()); }
    private MainActivity page() { return (MainActivity) getActivity(); }

    @PluginMethod
    public void getSecret(PluginCall call) {
        try { call.resolve(new JSObject().put("value", vault.get(call.getString("key")))); } catch (Exception problem) { fail(call, problem); }
    }

    @PluginMethod
    public void setSecret(PluginCall call) {
        try { vault.put(call.getString("key"), call.getString("value")); call.resolve(); } catch (Exception problem) { fail(call, problem); }
    }

    @PluginMethod
    public void removeSecret(PluginCall call) {
        vault.remove(call.getString("key"));
        call.resolve();
    }

    private static void fail(PluginCall call, Exception problem) {
        Log.e("semippom:vault", problem.getClass().getSimpleName()); // the name only
        call.reject("The phone's safe storage did not work. Restart the phone and try again.");
    }

    /** Asks where to keep a file, such as Downloads or Google Drive, and copies it there. */
    @PluginMethod
    public void saveFile(PluginCall call) {
        Intent choose = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream")).putExtra(Intent.EXTRA_TITLE, call.getString("name", "transactions"));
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
                // Half a file is worse than none.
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

    /** Which part of the check in src/device/check.js a debug build was started for. A released app has none. */
    @PluginMethod
    public void checkAsked(PluginCall call) { call.resolve(new JSObject().put("part", page().checkPart())); }

    @PluginMethod
    public void checkAnswer(PluginCall call) {
        if (!page().checkPart().isEmpty()) Log.i("semippom:check", call.getString("text", ""));
        call.resolve();
    }
}
