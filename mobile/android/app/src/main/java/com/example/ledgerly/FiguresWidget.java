package com.example.ledgerly;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONException;
import org.json.JSONObject;

/** The Home Screen widget. It shows the few words the app last stored and never reads the records. */
public class FiguresWidget extends AppWidgetProvider {
    static final String KEY = "widget";
    private static final int FIXED = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, FiguresWidget.class));
        if (ids.length > 0) new FiguresWidget().onUpdate(context, manager, ids);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        manager.updateAppWidget(ids, draw(context));
        String expires = read(context).optString("expires");
        if (!expires.isEmpty() && !ended(expires)) updateOn(context, expires);
    }

    // Dates are written yyyy-MM-dd, so they sort as text.
    private static boolean ended(String day) { return LocalDate.now().toString().compareTo(day) >= 0; }

    static RemoteViews draw(Context context) {
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.figures_widget);
        Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        view.setOnClickPendingIntent(R.id.widget, PendingIntent.getActivity(context, 1, open, FIXED));
        Intent add = new Intent(Intent.ACTION_VIEW, Uri.parse("ledgerly://add"), context, MainActivity.class);
        view.setOnClickPendingIntent(R.id.add, PendingIntent.getActivity(context, 2, add, FIXED));

        JSONObject figures = read(context);
        String expires = figures.optString("expires");
        boolean old = !expires.isEmpty() && ended(expires);
        boolean shown = figures.has("amount") && !old;
        view.setTextViewText(R.id.title, figures.optString("title", context.getString(R.string.app_name)));
        view.setTextViewText(R.id.amount, figures.optString("amount"));
        view.setViewVisibility(R.id.amount, shown ? View.VISIBLE : View.GONE);
        view.setTextViewText(R.id.note, shown ? figures.optString("note") : context.getString(old ? R.string.widget_old : R.string.widget_empty));
        return view;
    }

    /** Payday ends the figure, so the widget is drawn again when that day starts. */
    private static void updateOn(Context context, String day) {
        Intent update = new Intent(context, FiguresWidget.class).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context, FiguresWidget.class)));
        long at = LocalDate.parse(day).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        context.getSystemService(AlarmManager.class).set(AlarmManager.RTC, at, PendingIntent.getBroadcast(context, 3, update, FIXED));
    }

    private static JSONObject read(Context context) {
        try { return new JSONObject(LedgerlyPlugin.store(context).getString(KEY, "{}")); } catch (JSONException broken) { return new JSONObject(); }
    }
}
