package dev.aster.probe.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** One set of colours for a theme: a white or near-black page, soft grey groups, one blue. */
data class Palette(
    val ground: Color,
    val surface: Color,
    val tile: Color,
    val line: Color,
    val text: Color,
    val dim: Color,
    val faint: Color,
    val accent: Color,
    val onAccent: Color,
    val live: Color,
    val amber: Color,
    val red: Color,
    val bubble: Color,
    val track: Color,
    val well: Color,
    val edge: Color,
    val pillEdge: Color,
    val raised: Color,
    val dark: Boolean,
)

val LightPalette = Palette(
    ground = Color(0xFFFFFFFF),
    surface = Color(0xFFF2F2F6),
    tile = Color(0xFFFFFFFF),
    line = Color(0xFFE4E4E8),
    text = Color(0xFF111113),
    dim = Color(0xFF5F5F63),
    faint = Color(0xFF838388),
    accent = Color(0xFF0A6CF0),
    onAccent = Color(0xFFFFFFFF),
    live = Color(0xFF1A9E55),
    amber = Color(0xFFE07800),
    red = Color(0xFFC8273F),
    bubble = Color(0xFFE9E9EB),
    track = Color(0xFFE3E3E6),
    well = Color(0xFFF1F1F4),
    edge = Color(0x12000000),
    pillEdge = Color(0x1F000000),
    raised = Color(0xFFFFFFFF),
    dark = false,
)

val DarkPalette = Palette(
    ground = Color(0xFF0B0B0D),
    surface = Color(0xFF1C1C1E),
    tile = Color(0xFF1C1C1F),
    line = Color(0xFF2C2C2F),
    text = Color(0xFFF3F3F5),
    dim = Color(0xFFB9B9BE),
    faint = Color(0xFF94949A),
    accent = Color(0xFF3B82F6),
    onAccent = Color(0xFFFFFFFF),
    live = Color(0xFF53D39A),
    amber = Color(0xFFFFA94D),
    red = Color(0xFFFF7A8A),
    bubble = Color(0xFF2C2C2F),
    track = Color(0xFF3A3A3E),
    well = Color(0xFF101012),
    edge = Color(0x14FFFFFF),
    pillEdge = Color(0x29FFFFFF),
    raised = Color(0xFF2C2C2E),
    dark = true,
)

/** The colours in use. Every screen reads them from here, so switching the palette restyles the whole app. */
object Ink {
    var palette by mutableStateOf(LightPalette)
    val ground get() = palette.ground
    val surface get() = palette.surface
    val tile get() = palette.tile
    val line get() = palette.line
    val text get() = palette.text
    val dim get() = palette.dim
    val faint get() = palette.faint
    val accent get() = palette.accent
    val onAccent get() = palette.onAccent
    val live get() = palette.live
    val amber get() = palette.amber
    val red get() = palette.red
    val bubble get() = palette.bubble
    val track get() = palette.track
    val well get() = palette.well
    val edge get() = palette.edge
    val pillEdge get() = palette.pillEdge
    val raised get() = palette.raised
}

/** Tighter tracking as type grows, looser leading as it shrinks. */
private val typography = Typography(
    displaySmall = Type.largeTitle,
    labelSmall = Type.label,
    titleSmall = Type.section,
    bodyMedium = Type.body,
    labelLarge = Type.button,
    labelMedium = Type.body,
    bodySmall = Type.code.copy(fontSize = 11.sp, lineHeight = 17.sp),
)

val Gutter = 20.dp

/** The appearance someone picked in Settings: "System", "Light" or "Dark". */
object Look {
    var choice by mutableStateOf("System")
}

@Composable
fun AsterTheme(content: @Composable () -> Unit) {
    val system = isSystemInDarkTheme()
    val dark = when (Look.choice) {
        "Light" -> false
        "Dark" -> true
        else -> system
    }
    val palette = remember(dark) { (if (dark) DarkPalette else LightPalette).also { Ink.palette = it } }
    val scheme = if (palette.dark) {
        darkColorScheme(
            background = palette.ground,
            surface = palette.surface,
            onBackground = palette.text,
            onSurface = palette.text,
            primary = palette.accent,
            onPrimary = palette.onAccent,
            outline = palette.line,
        )
    } else {
        lightColorScheme(
            background = palette.ground,
            surface = palette.surface,
            onBackground = palette.text,
            onSurface = palette.text,
            primary = palette.accent,
            onPrimary = palette.onAccent,
            outline = palette.line,
        )
    }
    MaterialTheme(colorScheme = scheme, typography = typography, content = content)
}
