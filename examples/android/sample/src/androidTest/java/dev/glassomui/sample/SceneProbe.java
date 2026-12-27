package dev.glassomui.sample;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.view.FrameMetrics;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.PixelCopy;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.accessibility.AccessibilityNodeInfo;

import java.io.File;
import java.io.FileOutputStream;
import java.io.PrintWriter;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/** Local -PglassomProbe runner. Captures the app buffer before System UI. */
public final class SceneProbe extends Instrumentation {
    private final HandlerThread collector = new HandlerThread("GlassomUI measurements");
    private Handler handler;
    private File output;
    private Activity activity;
    private volatile String phase = "initial";
    private Bundle parameters;

    @Override public void onCreate(Bundle arguments) {
        parameters = arguments;
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        int status = Activity.RESULT_CANCELED;
        try {
            Context context = getTargetContext();
            if (!context.getPackageName().equals("dev.glassomui.sample.verification"))
                throw new IllegalStateException("Use the isolated probe variant");
            String runName = parameters.getString("run", "measurement");
            if (!runName.matches("[a-zA-Z0-9_-]+")) throw new IllegalArgumentException("Invalid run");
            output = new File(context.getExternalFilesDir(null), runName);
            if (!output.mkdir()) throw new IllegalStateException("Choose a fresh run name");
            // Only preferences of this disposable test variant are touched.
            context.getSharedPreferences("glass", Context.MODE_PRIVATE).edit()
                .putBoolean("dark", false).putString("style", "Prism")
                .putInt("opacity_Prism", 22).putInt("opacity_Dew", 50).putInt("opacity_Tactile", 50).commit();
            boolean fresh = "true".equals(parameters.getString("defaults"));
            if (fresh) context.getSharedPreferences("glass", Context.MODE_PRIVATE).edit().remove("style").commit();
            collector.start();
            handler = new Handler(collector.getLooper());
            if ("true".equals(parameters.getString("blur"))) {
                BlurProbe.run(output);
                result.putString("blur", "verified");
            }
            try (PrintWriter frames = new PrintWriter(new File(output, "frames.csv"), "UTF-8")) {
                frames.println("phase,observationsLost,intendedNs,actualNs,inputNs,animationNs,layoutNs,drawNs,syncNs,commandNs,gpuNs,totalNs,deadlineNs");
                Window.OnFrameMetricsAvailableListener listener = (window, m, lost) -> {
                    frames.print(phase + "," + lost);
                    for (int field : new int[]{FrameMetrics.INTENDED_VSYNC_TIMESTAMP, FrameMetrics.VSYNC_TIMESTAMP,
                        FrameMetrics.INPUT_HANDLING_DURATION, FrameMetrics.ANIMATION_DURATION,
                        FrameMetrics.LAYOUT_MEASURE_DURATION, FrameMetrics.DRAW_DURATION,
                        FrameMetrics.SYNC_DURATION, FrameMetrics.COMMAND_ISSUE_DURATION,
                        FrameMetrics.GPU_DURATION, FrameMetrics.TOTAL_DURATION, FrameMetrics.DEADLINE}) {
                        frames.print("," + m.getMetric(field));
                    }
                    frames.println();
                };
                activity = startActivitySync(new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                runOnMainSync(() -> activity.getWindow().addOnFrameMetricsAvailableListener(listener, handler));
                try {
                    if ("true".equals(parameters.getString("web"))) {
                        phase = "web-load";
                        WebProbe.run(this, activity, output, name -> phase = name,
                            name -> capture(name, 120), "true".equals(parameters.getString("tactile")));
                    } else if (fresh) capture("default", 2600);
                    else nativeScenes();
                } finally {
                    runOnMainSync(() -> activity.getWindow().removeOnFrameMetricsAvailableListener(listener));
                    CountDownLatch drained = new CountDownLatch(1);
                    handler.post(drained::countDown);
                    if (!drained.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Collector timeout");
                }
            }
            result.putString("captures", output.toString());
            result.putString("hardwareCanvas", String.valueOf(activity.getWindow().getDecorView().isHardwareAccelerated()));
            status = Activity.RESULT_OK;
        } catch (Throwable error) {
            result.putString("failure", android.util.Log.getStackTraceString(error));
        } finally {
            if (activity != null) runOnMainSync(activity::finish);
            collector.quitSafely();
            finish(status, result);
        }
    }

    private void nativeScenes() throws Exception {
        capture("start", 2600);
        change("dew", "Dew", 1100);
        change("sheet", "알림 설정 예시 열기", 900);
        change("close", "완료", 950);
        change("dark", "다크 모드", 1800);
        change("lake", "호수", 1800);
        change("prism", "Prism", 1100);
        change("city", "도시", 1800);
        change("day", "다크 모드", 1800);
        // Rapid changes must not let an older photo win the race.
        phase = "rapid";
        tap("호수"); tap("숲"); tap("도시");
        capture("latest", 2000);
        phase = "resize";
        resize(0.83f);
        capture("compact", 1150);
        phase = "restore";
        resize(0.88f); resize(0.95f); resize(1f);
        capture("restored", 1500);
        if ("true".equals(parameters.getString("tactile"))) {
            change("tactile", "Tactile", 1600);
            change("tactile-sheet", "알림 설정 예시 열기", 1100);
            change("tactile-close", "완료", 1600);
            change("tactile-prism", "Prism", 1200);
        }
    }

    private static Rect find(AccessibilityNodeInfo node, String label) {
        if (node == null) return null;
        if (label.equals(String.valueOf(node.getText())) || label.equals(String.valueOf(node.getContentDescription()))) {
            Rect bounds = new Rect();
            node.getBoundsInScreen(bounds);
            if (!bounds.isEmpty() && node.isVisibleToUser() &&
                (!label.equals("다크 모드") || node.isClickable())) return bounds;
        }
        for (int i=0;i<node.getChildCount();i++) {
            Rect bounds = find(node.getChild(i), label);
            if (bounds != null) return bounds;
        }
        return null;
    }

    private void tap(String label) {
        long deadline = SystemClock.uptimeMillis()+5000;
        Rect rect;
        do {
            rect = find(getUiAutomation().getRootInActiveWindow(), label);
            if (rect != null) break;
            SystemClock.sleep(50);
        } while (SystemClock.uptimeMillis() < deadline);
        if (rect == null) throw new IllegalStateException("Missing control " + label);
        long start = SystemClock.uptimeMillis();
        for (int action : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
            MotionEvent e = MotionEvent.obtain(start, SystemClock.uptimeMillis(), action, rect.centerX(), rect.centerY(), 0);
            e.setSource(InputDevice.SOURCE_TOUCHSCREEN);
            sendPointerSync(e);
            e.recycle();
            SystemClock.sleep(38);
        }
    }

    private void change(String name, String label, long delay) throws Exception {
        phase = name;
        tap(label);
        capture(name, delay);
    }

    private void resize(float factor) {
        runOnMainSync(() -> {
            ViewGroup root = activity.findViewById(android.R.id.content);
            View compose = root.getChildAt(0);
            ViewGroup.LayoutParams params = compose.getLayoutParams();
            params.width = factor == 1f ? ViewGroup.LayoutParams.MATCH_PARENT : Math.round(root.getWidth() * factor);
            params.height = factor == 1f ? ViewGroup.LayoutParams.MATCH_PARENT : Math.round(root.getHeight() * factor);
            compose.setLayoutParams(params);
        });
        SystemClock.sleep(25);
    }

    private void capture(String name, long delay) throws Exception {
        SystemClock.sleep(delay);
        waitForIdleSync();
        Window window = activity.getWindow();
        Bitmap pixels = Bitmap.createBitmap(window.getDecorView().getWidth(), window.getDecorView().getHeight(), Bitmap.Config.ARGB_8888);
        try (FileOutputStream stream = new FileOutputStream(new File(output,name+".png"))) {
            CountDownLatch ready = new CountDownLatch(1);
            AtomicInteger status = new AtomicInteger(-1);
            runOnMainSync(() -> PixelCopy.request(window,pixels,code -> {status.set(code);ready.countDown();},handler));
            if (!ready.await(10,TimeUnit.SECONDS) || status.get() != PixelCopy.SUCCESS)
                throw new IllegalStateException("PixelCopy failed " + status.get());
            if (!pixels.compress(Bitmap.CompressFormat.PNG,100,stream)) throw new IllegalStateException("PNG failed");
        } finally {
            pixels.recycle();
        }
    }
}
