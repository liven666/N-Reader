package com.liven666.nreader;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.WindowInsetsCompat;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.filters.SdkSuppress;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
@SdkSuppress(minSdkVersion = 30)
public class SystemBarInsetsTest {
    private Context context() {
        return InstrumentationRegistry.getInstrumentation().getTargetContext();
    }

    private WindowInsetsCompat insets(Insets bars, Insets cutout, int keyboardBottom) {
        int barTypes = WindowInsetsCompat.Type.systemBars();
        return new WindowInsetsCompat.Builder()
            .setInsets(barTypes, bars)
            .setInsetsIgnoringVisibility(barTypes, bars)
            .setVisible(barTypes, true)
            .setInsets(WindowInsetsCompat.Type.displayCutout(), cutout)
            .setInsetsIgnoringVisibility(WindowInsetsCompat.Type.displayCutout(), cutout)
            .setInsets(WindowInsetsCompat.Type.ime(), Insets.of(0, 0, 0, keyboardBottom))
            .setVisible(WindowInsetsCompat.Type.ime(), keyboardBottom > 0)
            .build();
    }

    private void layout(View content) {
        content.measure(
            View.MeasureSpec.makeMeasureSpec(1080, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(2400, View.MeasureSpec.EXACTLY)
        );
        content.layout(0, 0, 1080, 2400);
    }

    @Test
    public void targetsReaderApp() {
        assertEquals("com.liven666.nreader", context().getPackageName());
    }

    @Test
    public void pageStaysInsideStatusAndNavigationBars() {
        FrameLayout content = new FrameLayout(context());
        View page = new View(context());
        content.addView(page, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ));
        SystemBarInsets.applyToView(content, insets(Insets.of(0, 72, 0, 36), Insets.NONE, 0));
        layout(content);

        assertEquals(72, page.getTop());
        assertEquals(2364, page.getBottom());
        assertEquals(1080, page.getWidth());
    }

    @Test
    public void landscapeCutoutAndSideNavigationUseLargestInset() {
        View content = new View(context());
        SystemBarInsets.applyToView(content, insets(
            Insets.of(0, 24, 48, 0), Insets.of(100, 40, 0, 0), 0
        ));

        assertEquals(100, content.getPaddingLeft());
        assertEquals(40, content.getPaddingTop());
        assertEquals(48, content.getPaddingRight());
        assertEquals(0, content.getPaddingBottom());
    }

    @Test
    public void keyboardDismissalRestoresNavigationInsetWithoutAccumulating() {
        View content = new View(context());
        WindowInsetsCompat keyboard = insets(Insets.of(0, 72, 0, 36), Insets.NONE, 600);
        SystemBarInsets.applyToView(content, keyboard);
        SystemBarInsets.applyToView(content, keyboard);
        assertEquals(600, content.getPaddingBottom());
        assertEquals(72, content.getPaddingTop());

        SystemBarInsets.applyToView(content, insets(Insets.of(0, 72, 0, 36), Insets.NONE, 0));
        assertEquals(36, content.getPaddingBottom());

        SystemBarInsets.applyToView(content, insets(Insets.NONE, Insets.NONE, 0));
        assertEquals(0, content.getPaddingTop());
        assertEquals(0, content.getPaddingBottom());
    }

    @Test
    public void childrenReceiveZeroHandledInsetsButKeepGestureInformation() {
        WindowInsetsCompat source = new WindowInsetsCompat.Builder(
            insets(Insets.of(0, 72, 0, 36), Insets.of(24, 0, 0, 0), 600)
        ).setInsets(WindowInsetsCompat.Type.mandatorySystemGestures(), Insets.of(12, 0, 12, 20))
            .build();
        WindowInsetsCompat remaining = SystemBarInsets.applyToView(new View(context()), source);
        int safeTypes = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();

        assertEquals(Insets.NONE, remaining.getInsets(safeTypes | WindowInsetsCompat.Type.ime()));
        assertEquals(Insets.NONE, remaining.getInsetsIgnoringVisibility(safeTypes));
        assertEquals(Insets.of(12, 0, 12, 20), remaining.getInsets(
            WindowInsetsCompat.Type.mandatorySystemGestures()
        ));
        assertFalse(remaining.isConsumed());
    }

    @Test
    public void browserToolbarKeepsItsHeightBelowStatusBar() {
        LinearLayout content = new LinearLayout(context());
        content.setOrientation(LinearLayout.VERTICAL);
        View toolbar = new View(context());
        View page = new View(context());
        content.addView(toolbar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 60));
        content.addView(page, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        SystemBarInsets.applyToView(content, insets(Insets.of(0, 72, 0, 36), Insets.NONE, 0));
        layout(content);

        assertEquals(72, toolbar.getTop());
        assertEquals(60, toolbar.getHeight());
        assertEquals(132, page.getTop());
        assertEquals(2364, page.getBottom());
    }
}
