package com.liven666.nreader;

import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.Window;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

final class SystemBarInsets {
    private SystemBarInsets() {}

    static void install(Window window, View content, int surfaceColor, boolean darkSurface) {
        WindowCompat.enableEdgeToEdge(window);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            window.setNavigationBarColor(Color.BLACK);
        }
        updateAppearance(window, content, surfaceColor, darkSurface);

        content.setFitsSystemWindows(false);
        ViewCompat.setOnApplyWindowInsetsListener(content, SystemBarInsets::applyToView);
        content.post(() -> ViewCompat.requestApplyInsets(content));
    }

    static void updateAppearance(Window window, View content, int surfaceColor, boolean darkSurface) {
        content.setBackgroundColor(surfaceColor);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, content);
        controller.setAppearanceLightStatusBars(!darkSurface);
        controller.setAppearanceLightNavigationBars(!darkSurface);
    }

    static WindowInsetsCompat applyToView(View content, WindowInsetsCompat insets) {
        int safeTypes = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
        Insets safe = insets.getInsets(safeTypes);
        Insets keyboard = insets.isVisible(WindowInsetsCompat.Type.ime())
            ? insets.getInsets(WindowInsetsCompat.Type.ime()) : Insets.NONE;
        Insets padding = Insets.max(safe, keyboard);
        content.setPadding(padding.left, padding.top, padding.right, padding.bottom);

        // The native container owns these insets, including IME resizing. Send zeros
        // (not CONSUMED) so WebView clears stale CSS/viewport offsets after changes.
        return new WindowInsetsCompat.Builder(insets)
            .setDisplayCutout(null)
            .setInsets(safeTypes | WindowInsetsCompat.Type.ime(), Insets.NONE)
            .setInsetsIgnoringVisibility(safeTypes, Insets.NONE)
            .build();
    }
}
