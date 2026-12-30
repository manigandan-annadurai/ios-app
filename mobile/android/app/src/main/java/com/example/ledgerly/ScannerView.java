package com.example.ledgerly;

import android.annotation.SuppressLint;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.HybridBinarizer;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/** A full-screen camera that reads one QR code and closes. Pictures are never kept, and the code is read on the phone. */
@SuppressLint("ViewConstructor")
final class ScannerView extends FrameLayout {
    private final MainActivity page;
    private final Consumer<String> done;
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final MultiFormatReader reader = new MultiFormatReader();
    private final PreviewView preview;
    private final TextView message;
    private final ImageButton light;
    private ProcessCameraProvider provider;
    private Camera camera;
    private boolean finished, lit;
    private final OnBackPressedCallback back = new OnBackPressedCallback(true) {
        @Override public void handleOnBackPressed() { finish(null); }
    };

    ScannerView(MainActivity page, Consumer<String> done) {
        super(page);
        this.page = page;
        this.done = done;
        setBackgroundColor(Color.BLACK);
        setClickable(true);
        reader.setHints(Map.of(DecodeHintType.POSSIBLE_FORMATS, List.of(BarcodeFormat.QR_CODE)));
        preview = new PreviewView(page);
        preview.setImplementationMode(PreviewView.ImplementationMode.COMPATIBLE);
        addView(preview, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        addView(new Frame(), new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        message = new TextView(page);
        message.setText(R.string.scan_hint);
        message.setTextColor(Color.WHITE);
        message.setTextSize(17);
        message.setGravity(Gravity.CENTER);
        LayoutParams below = new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        below.setMargins(dp(32), 0, dp(32), 0);
        message.setTranslationY(dp(176));
        addView(message, below);

        FrameLayout bar = new FrameLayout(page);
        ImageButton close = button(R.drawable.ic_close, R.string.close);
        close.setOnClickListener(v -> finish(null));
        light = button(R.drawable.ic_light, R.string.light_on);
        light.setVisibility(GONE);
        light.setOnClickListener(v -> toggleLight());
        bar.addView(close, new LayoutParams(dp(52), dp(52), Gravity.START));
        bar.addView(light, new LayoutParams(dp(52), dp(52), Gravity.END));
        addView(bar, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.TOP));
        bar.setPadding(dp(16), dp(12), dp(16), 0);
        ViewCompat.setOnApplyWindowInsetsListener(bar, (v, insets) -> {
            var edges = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(dp(16) + edges.left, dp(12) + edges.top, dp(16) + edges.right, 0);
            return insets;
        });
    }

    void open() {
        page.cover().addView(this, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        page.getOnBackPressedDispatcher().addCallback(page, back);
        page.getBridge().getWebView().setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        ViewCompat.requestApplyInsets(this);
        ListenableFuture<ProcessCameraProvider> starting = ProcessCameraProvider.getInstance(page);
        starting.addListener(() -> {
            if (finished) return;
            try {
                provider = starting.get();
                Preview picture = new Preview.Builder().build();
                picture.setSurfaceProvider(preview.getSurfaceProvider());
                ImageAnalysis reading = new ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build();
                reading.setAnalyzer(work, this::read);
                CameraSelector side = provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) ? CameraSelector.DEFAULT_BACK_CAMERA : CameraSelector.DEFAULT_FRONT_CAMERA;
                camera = provider.bindToLifecycle(page, side, picture, reading);
                light.setVisibility(camera.getCameraInfo().hasFlashUnit() ? VISIBLE : GONE);
            } catch (Exception problem) {
                message.setText(R.string.scan_failed);
            }
        }, ContextCompat.getMainExecutor(page));
    }

    private void read(ImageProxy image) {
        try (image) {
            ImageProxy.PlaneProxy plane = image.getPlanes()[0];
            ByteBuffer grey = plane.getBuffer();
            int wide = plane.getRowStride();
            // The last row may be shorter than the others.
            byte[] bytes = new byte[wide * image.getHeight()];
            grey.get(bytes, 0, Math.min(bytes.length, grey.remaining()));
            var source = new PlanarYUVLuminanceSource(bytes, wide, image.getHeight(), 0, 0, image.getWidth(), image.getHeight(), false);
            String text = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source))).getText();
            post(() -> finish(text));
        } catch (ReaderException none) {
            // No code in this picture.
        } finally {
            reader.reset();
        }
    }

    private void toggleLight() {
        if (camera == null) return;
        lit = !lit;
        camera.getCameraControl().enableTorch(lit);
        light.setContentDescription(page.getString(lit ? R.string.light_off : R.string.light_on));
        light.setAlpha(lit ? 1f : 0.75f);
    }

    private void finish(String text) {
        if (finished) return;
        finished = true;
        if (text != null) performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        if (provider != null) provider.unbindAll();
        work.shutdown();
        back.remove();
        page.getBridge().getWebView().setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        page.cover().removeView(this);
        done.accept(text);
    }

    private ImageButton button(int icon, int label) {
        ImageButton button = new ImageButton(page);
        button.setImageResource(icon);
        button.setBackgroundResource(R.drawable.round_button);
        button.setContentDescription(page.getString(label));
        return button;
    }

    private int dp(int size) { return Math.round(size * getResources().getDisplayMetrics().density); }

    /** Darkens everything but a square in the middle. */
    private final class Frame extends View {
        private final Paint shade = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path around = new Path();
        private final RectF hole = new RectF();

        Frame() {
            super(page);
            shade.setColor(0x8C000000);
            line.setColor(page.getColor(R.color.mint));
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(ScannerView.this.dp(4));
        }

        @Override
        protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
            float half = Math.min(ScannerView.this.dp(260), width - ScannerView.this.dp(80)) / 2f, round = ScannerView.this.dp(24);
            hole.set(width / 2f - half, height / 2f - half, width / 2f + half, height / 2f + half);
            around.reset();
            around.setFillType(Path.FillType.EVEN_ODD);
            around.addRect(0, 0, width, height, Path.Direction.CW);
            around.addRoundRect(hole, round, round, Path.Direction.CW);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            canvas.drawPath(around, shade);
            canvas.drawRoundRect(hole, ScannerView.this.dp(24), ScannerView.this.dp(24), line);
        }
    }
}
