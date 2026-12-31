package com.example.kaasukanakku;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Key;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.spec.GCMParameterSpec;

/** Keeps the sign-in encrypted. The key is made inside the Android Keystore and cannot leave this phone. */
class Vault {
    private static final String KEY = "sign-in";
    private static final int IV = 12;
    private final SharedPreferences store;

    Vault(Context context) { store = context.getSharedPreferences("vault", Context.MODE_PRIVATE); }

    void put(String name, String value) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
        byte[] iv = cipher.getIV(), hidden = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)), all = new byte[IV + hidden.length];
        System.arraycopy(iv, 0, all, 0, IV);
        System.arraycopy(hidden, 0, all, IV, hidden.length);
        if (!store.edit().putString(name, Base64.encodeToString(all, Base64.NO_WRAP)).commit()) throw new IllegalStateException("not written");
    }

    /** Nothing if it was never kept, or if the key is gone. Then the person signs in again. */
    String get(String name) throws Exception {
        String kept = store.getString(name, null);
        if (kept == null) return null;
        try {
            byte[] all = Base64.decode(kept, Base64.NO_WRAP);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 0, IV));
            cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
            return new String(cipher.doFinal(all, IV, all.length - IV), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException unreadable) {
            remove(name);
            return null;
        }
    }

    void remove(String name) { store.edit().remove(name).commit(); }

    private static Key key() throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        Key known = keys.getKey(KEY, null);
        if (known != null) return known;
        KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        maker.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return maker.generateKey();
    }
}
