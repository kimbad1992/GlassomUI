package dev.glassomui.sample;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.res.AssetManager;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.InputStream;
import java.io.PrintWriter;
import java.util.Arrays;
import java.util.Objects;
import java.util.Scanner;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

/** Runs only in the isolated instrumentation app. Assets are part of the test APK. */
final class WebProbe {
    interface Capture { void save(String name) throws Exception; }

    private static String asset(AssetManager assets, String name) throws Exception {
        try (InputStream input = assets.open(name);
             Scanner scanner = new Scanner(input, "UTF-8").useDelimiter("\\A")) {
            return scanner.next();
        }
    }

    private static String evaluate(Instrumentation test, WebView view, String expression) throws Exception {
        AtomicReference<String> result = new AtomicReference<>();
        CountDownLatch done = new CountDownLatch(1);
        test.runOnMainSync(() -> view.evaluateJavascript(expression, value -> {
            result.set(value);
            done.countDown();
        }));
        if (!done.await(15, TimeUnit.SECONDS)) throw new IllegalStateException("No WebView response");
        return result.get();
    }

    private static JSONObject ready(Instrumentation test, WebView view) throws Exception {
        long end = SystemClock.uptimeMillis() + 30000;
        do {
            String value = evaluate(test, view, "window.observation || null");
            if (value != null && !value.equals("null")) {
                JSONObject result = new JSONObject(value);
                if (result.has("error")) throw new IllegalStateException(result.getString("error"));
                if (!"lens".equals(result.getString("render"))) throw new IllegalStateException(result.toString());
                return result;
            }
            SystemClock.sleep(50);
        } while (SystemClock.uptimeMillis() < end);
        throw new IllegalStateException("WebView page did not settle");
    }

    static void run(Instrumentation test, Activity activity, File output, Consumer<String> phase,
                    Capture capture, boolean tactile) throws Exception {
        AssetManager assets = test.getContext().getAssets();
        boolean companion = Arrays.asList(Objects.requireNonNull(assets.list("")))
            .contains("glassomui-webview.css");
        String html = asset(assets,"stack.html")
            .replace("/* KIT_STYLE */",asset(assets,"glassomui-all.css")
                + (companion ? "\n" + asset(assets,"glassomui-webview.css") : ""))
            .replace("/* KIT_SCRIPT */",asset(assets,"glassomui.js"));
        AtomicReference<WebView> created = new AtomicReference<>();
        test.runOnMainSync(() -> {
            WebView view = new WebView(activity);
            created.set(view);
            WebSettings settings = view.getSettings();
            settings.setBlockNetworkLoads(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setJavaScriptEnabled(true);
            activity.setContentView(view);
            view.loadDataWithBaseURL("https://glassomui.invalid/",html,"text/html","UTF-8",null);
        });
        WebView view = created.get();
        try (PrintWriter log = new PrintWriter(new File(output,"web.json"),"UTF-8")) {
            JSONObject first = ready(test, view);
            JSONArray samples = new JSONArray();
            int[] offset = new int[2];
            test.runOnMainSync(() -> view.getLocationInWindow(offset));
            JSONObject report = new JSONObject().put("provider",WebView.getCurrentWebViewPackage().versionName)
                .put("companion",companion).put("offset",new JSONArray(offset))
                .put("initial",first).put("samples",samples).put("tactile",tactile);
            try {
                java.util.List<String> styles = new java.util.ArrayList<>();
                styles.add("prism");
                if ("webgl2".equals(first.getString("engine"))) styles.add("dew");
                if (tactile) styles.add("tactile");
                for (String style : styles) {
                    for (String step : new String[]{"single","double","triple","off","on","move","reorder","fresh","motion","restore"}) {
                        String id = style + "-" + step;
                        phase.accept(id);
                        evaluate(test,view,"window.runStep('" + style + "','" + step + "');true");
                        JSONObject sample = ready(test,view);
                        if (!id.equals(sample.getString("id")) || !style.equals(sample.getString("style")))
                            throw new IllegalStateException(sample.toString());
                        samples.put(sample);
                        CountDownLatch shown = new CountDownLatch(1);
                        test.runOnMainSync(() -> view.postVisualStateCallback(1L, new WebView.VisualStateCallback() {
                            @Override public void onComplete(long id) { shown.countDown(); }
                        }));
                        if (!shown.await(15,TimeUnit.SECONDS)) throw new IllegalStateException("No visual update");
                        capture.save(id);
                    }
                }
            } finally {
                log.println(report.toString(2));
            }
        } finally {
            test.runOnMainSync(() -> {
                if (view.getParent() instanceof ViewGroup) ((ViewGroup)view.getParent()).removeView(view);
                view.destroy();
            });
        }
    }
}
