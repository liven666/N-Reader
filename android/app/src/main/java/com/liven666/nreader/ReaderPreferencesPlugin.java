package com.liven666.nreader;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.view.View;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "ReaderPreferences")
public class ReaderPreferencesPlugin extends Plugin {
    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("reader_display", Context.MODE_PRIVATE);
    }

    static boolean isDark(Configuration config) {
        return (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private static JSObject system(Configuration config) {
        JSObject result = new JSObject();
        result.put("dark", isDark(config));
        result.put("language", config.getLocales().get(0).toLanguageTag());
        return result;
    }

    @PluginMethod
    public void getSystem(PluginCall call) {
        call.resolve(system(getContext().getResources().getConfiguration()));
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration config) {
        notifyListeners("systemChanged", system(config));
    }

    @PluginMethod
    public void setPreferences(PluginCall call) {
        String theme = call.getString("theme", "system");
        String language = call.getString("language", "system");
        preferences(getContext()).edit().putString("theme", theme).putString("language", language).apply();
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).configureSystemInsets();
            call.resolve();
        });
    }

    // Scope overrides to app chrome. Leave the device configuration and website locale untouched.
    static Context ui(Context context) {
        SharedPreferences saved = preferences(context);
        Configuration config = new Configuration(context.getResources().getConfiguration());
        String language = saved.getString("language", "system");
        boolean chinese = "system".equals(language)
            ? "zh".equals(config.getLocales().get(0).getLanguage()) : "zh-CN".equals(language);
        config.setLocale(chinese ? Locale.SIMPLIFIED_CHINESE : Locale.ENGLISH);
        String theme = saved.getString("theme", "system");
        boolean dark = "system".equals(theme) ? isDark(config) : "dark".equals(theme);
        config.uiMode = (config.uiMode & ~Configuration.UI_MODE_NIGHT_MASK)
            | (dark ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
        return context.createConfigurationContext(config);
    }

    static Context applyBars(Activity activity, View content) {
        Context ui = ui(activity);
        SystemBarInsets.install(activity.getWindow(), content, ui.getColor(R.color.reader_surface),
            isDark(ui.getResources().getConfiguration()));
        return ui;
    }
}
