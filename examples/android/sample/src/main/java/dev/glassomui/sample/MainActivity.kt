package dev.glassomui.sample

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Bundle
import android.util.Log
import android.view.WindowInsetsController
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.edit
import dev.glassomui.GlassStyle
import dev.glassomui.GlassomBackdrop
import dev.glassomui.GlassomButton
import dev.glassomui.GlassomButtonVariant
import dev.glassomui.GlassomCard
import dev.glassomui.GlassomChoicePill
import dev.glassomui.GlassomInputPill
import dev.glassomui.GlassomRangeSlider
import dev.glassomui.GlassomRow
import dev.glassomui.GlassomSegment
import dev.glassomui.GlassomSheet
import dev.glassomui.GlassomSlider
import dev.glassomui.GlassomSwitch
import dev.glassomui.GlassomTokens
import dev.glassomui.GlassomTopBar
import dev.glassomui.LocalGlassomBackdrop
import dev.glassomui.LocalGlassomPalette
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { GlassDemo() }
    }
}

private enum class Wallpaper(val label: String, val asset: String) {
    City("도시", "skyline.webp"),
    Lake("호수", "alpine.webp"),
    Forest("숲", "forest.webp"),
}

@Composable
private fun ComponentActivity.GlassDemo() {
    val context = LocalContext.current
    val preferences = remember(context) { context.getSharedPreferences("glass", Context.MODE_PRIVATE) }
    val systemDark = isSystemInDarkTheme()
    var dark by rememberSaveable { mutableStateOf(preferences.getBoolean("dark", systemDark)) }
    LaunchedEffect(dark) {
        val bars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
            WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        window.insetsController?.setSystemBarsAppearance(if (dark) 0 else bars, bars)
    }
    var style by remember {
        val name = preferences.getString("style", null)
        mutableStateOf(GlassStyle.entries.firstOrNull { it.name == name } ?: GlassStyle.Default)
    }
    val opacityKey = "opacity_${style.name}"
    var opacity by remember(style) {
        mutableIntStateOf(preferences.getInt(opacityKey, style.defaultOpacity).coerceIn(0, 100))
    }
    var wallpaper by rememberSaveable { mutableStateOf(Wallpaper.City) }
    val photo by produceState<Bitmap?>(null, wallpaper) {
        val asset = wallpaper.asset
        value = withContext(Dispatchers.IO) {
            context.assets.open(asset).use { BitmapFactory.decodeStream(it) }
        }
    }
    var showSheet by rememberSaveable { mutableStateOf(false) }
    BackHandler(showSheet) { showSheet = false }

    GlassomBackdrop(
        glassStyle = style,
        darkTheme = dark,
        opacityPercent = opacity,
        wallpaper = photo,
    ) {
        val backdrop = LocalGlassomBackdrop.current
        LaunchedEffect(backdrop?.sceneRevision, style) {
            if (backdrop != null && backdrop.scene.isReady) {
                withFrameNanos { }
                Log.i("GlassomUI", "AGSL=${backdrop.optics.supportsRefraction()} error=${backdrop.optics.lastError}" +
                    " surface=${backdrop.optics.lastSurfacePath} style=$style rev=${backdrop.sceneRevision}")
            }
        }
        BoxWithConstraints(Modifier.fillMaxSize().navigationBarsPadding()) {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()).heightIn(min = maxHeight),
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                GlassomTopBar(title = "GlassomUI")
                Column(
                    modifier = Modifier.padding(GlassomTokens.SpacingDp.PAGE_PAD.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    GlassomCard {
                        GlassomRow(label = "다크 모드") {
                            GlassomSwitch(
                                checked = dark,
                                onCheckedChange = {
                                    dark = it
                                    preferences.edit { putBoolean("dark", it) }
                                },
                                modifier = Modifier.semantics { contentDescription = "다크 모드" },
                            )
                        }
                        GlassomSegment(
                            options = GlassStyle.entries.map { it.name },
                            selectedIndex = style.ordinal,
                            onSelect = {
                                style = GlassStyle.entries[it]
                                preferences.edit { putString("style", style.name) }
                            },
                            onGlassSurface = true,
                        )
                        GlassomSlider(
                            label = "불투명도",
                            value = opacity.toFloat(),
                            onValueChange = {
                                val next = it.roundToInt()
                                if (next != opacity) {
                                    opacity = next
                                    preferences.edit { putInt(opacityKey, next) }
                                }
                            },
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Wallpaper.entries.forEach { scene ->
                                GlassomChoicePill(
                                    text = scene.label,
                                    selected = wallpaper == scene,
                                    onClick = { wallpaper = scene },
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                    }
                    GlassomButton(
                        text = "알림 설정 예시 열기",
                        variant = GlassomButtonVariant.Primary,
                        fullWidth = true,
                        onClick = { showSheet = true },
                    )
                }
            }
        }
        NotificationSheet(visible = showSheet, onDismiss = { showSheet = false })
    }
}

@Composable
private fun NotificationSheet(visible: Boolean, onDismiss: () -> Unit) {
    var label by rememberSaveable { mutableStateOf("") }
    var vibrate by rememberSaveable { mutableStateOf(true) }
    var startHour by rememberSaveable { mutableIntStateOf(8) }
    var endHour by rememberSaveable { mutableIntStateOf(19) }

    GlassomSheet(visible = visible, title = "알림 설정 예시", onDismiss = onDismiss) {
        GlassomInputPill(value = label, onValueChange = { label = it }, placeholder = "알림 이름")
        GlassomCard {
            val palette = LocalGlassomPalette.current
            Text(
                text = "알림 시간대  ${startHour}시 – ${endHour}시",
                fontSize = GlassomTokens.TypographySp.SUBTITLE.sp,
                fontWeight = FontWeight.Bold,
                color = palette.ink,
            )
            GlassomRangeSlider(
                startValue = startHour.toFloat(),
                endValue = endHour.toFloat(),
                valueRange = 0f..24f,
                minSpan = 1f,
                onRangeChange = { start, end ->
                    startHour = start.roundToInt()
                    endHour = end.roundToInt()
                },
            )
            GlassomRow(label = "진동", showDivider = true) {
                GlassomSwitch(
                    checked = vibrate,
                    onCheckedChange = { vibrate = it },
                    modifier = Modifier.semantics { contentDescription = "진동" },
                )
            }
        }
        GlassomButton(
            text = "완료",
            onClick = onDismiss,
            variant = GlassomButtonVariant.Primary,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
