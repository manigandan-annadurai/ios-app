package com.example.ledgerly;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;

/** The page's splash at the same positions, so nothing jumps: the artwork's ring centre sits 90 above the middle. */
class LaunchPicture extends FrameLayout {
    LaunchPicture(Context context, boolean ringDrawn) {
        super(context);
        setLayoutParams(new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        setClickable(true); // nothing behind it can be touched
        ImageView back = new ImageView(context);
        back.setScaleType(ImageView.ScaleType.FIT_XY);
        back.setImageResource(R.drawable.launch_back);
        addView(back, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        if (ringDrawn) place(R.drawable.ring, 200, 200, -90);
        place(R.drawable.launch_art, 300, 330, -25);
    }

    private void place(int picture, int width, int height, int down) {
        ImageView view = new ImageView(getContext());
        view.setImageResource(picture);
        view.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LayoutParams at = new LayoutParams(dp(width), dp(height), Gravity.CENTER);
        view.setTranslationY(dp(down));
        addView(view, at);
    }

    int dp(int size) { return Math.round(size * getResources().getDisplayMetrics().density); }
}
