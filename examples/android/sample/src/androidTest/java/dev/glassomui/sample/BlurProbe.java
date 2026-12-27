package dev.glassomui.sample;

import android.graphics.Bitmap;

import dev.glassomui.GlassomScene;

import java.io.File;
import java.io.PrintWriter;
import java.util.Arrays;
import java.util.Random;

/** Compare with a direct, independently clamped kernel before timing warmed blur calls. */
final class BlurProbe {
    private BlurProbe() {}

    static void run(File dir) throws Exception {
        Random random = new Random(41);
        for (int w : new int[]{1, 2, 7, 33, 48}) for (int h : new int[]{1, 4, 17, 39}) {
            int[] src = new int[w*h], result = new int[w*h];
            for (int i = 0; i < src.length; i++) src[i] = 0xff000000 | random.nextInt();
            src[0] = 0xffffffff;
            for (int radius : new int[]{0, 1, 2, 3, 5, 6, 13, 30, 127, 128, 129}) {
                Bitmap bmp = Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
                bmp.setPixels(src,0,w,0,0,w,h);
                GlassomScene.fastBlur3Pass(bmp,radius);
                bmp.getPixels(result,0,w,0,0,w,h);
                bmp.recycle();
                int[] expected = src;
                if (radius > 0 && w > 1 && h > 1) {
                    for (int i = 0; i < 6; i++) expected = average(expected,w,h,radius,i % 2 == 0);
                }
                if (!Arrays.equals(result,expected))
                    throw new AssertionError("Inexact blur " + w + "x" + h + " at " + radius);
            }
        }
        try (PrintWriter out = new PrintWriter(new File(dir,"blur.csv"),"UTF-8")) {
            out.println("width,height,radius,ns");
            for (int radius : new int[]{3,6,4}) {
                int w = radius == 3 ? 540 : 270, h = radius == 3 ? 1200 : 600;
                int[] src = new int[w*h];
                for (int i = 0; i < src.length; i++) src[i] = 0xff000000 | random.nextInt();
                Bitmap bmp = Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
                for (int i = -4; i < 16; i++) {
                    bmp.setPixels(src,0,w,0,0,w,h);
                    long start = System.nanoTime();
                    GlassomScene.fastBlur3Pass(bmp,radius);
                    long elapsed = System.nanoTime() - start;
                    if (i >= 0) out.println(w+","+h+","+radius+","+elapsed);
                }
                bmp.recycle();
            }
        }
    }

    private static int[] average(int[] src, int w, int h, int r, boolean horizontal) {
        int[] dst = new int[src.length];
        for (int i = 0; i < src.length; i++) {
            int red = 0, green = 0, blue = 0;
            for (int j = -r; j <= r; j++) {
                int x = Math.max(0,Math.min(w-1,i % w + (horizontal ? j : 0)));
                int y = Math.max(0,Math.min(h-1,i / w + (horizontal ? 0 : j)));
                int pixel = src[y*w + x];
                red += (pixel >>> 16) & 255;
                green += (pixel >>> 8) & 255;
                blue += pixel & 255;
            }
            int n = 2*r+1;
            dst[i] = 0xff000000 | ((red/n)<<16) | ((green/n)<<8) | (blue/n);
        }
        return dst;
    }
}
