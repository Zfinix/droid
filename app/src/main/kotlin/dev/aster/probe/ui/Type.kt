package dev.aster.probe.ui

import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import dev.aster.probe.R

/** Inter at one optical size: 14 for text, 30 for the display cut that headings use. */
@OptIn(ExperimentalTextApi::class)
private fun inter(weight: Int, opsz: Float) = Font(
    R.font.inter_variable,
    FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight), FontVariation.Setting("opsz", opsz)),
)

val Inter = FontFamily(inter(400, 14f), inter(500, 14f), inter(550, 14f), inter(600, 14f), inter(700, 14f))

val InterDisplay = FontFamily(inter(500, 30f), inter(550, 30f), inter(600, 30f))

val Mono = FontFamily(Font(R.font.jetbrainsmono, FontWeight.Normal))

private val tight = PlatformTextStyle(includeFontPadding = false)

private const val FEATURES = "cv01, cv09, ss03"

private fun text(size: Float, line: Float, weight: Int = 400, tracking: Float = -0.01f) = TextStyle(
    fontFamily = Inter,
    fontSize = size.sp,
    lineHeight = (size * line).sp,
    fontWeight = FontWeight(weight),
    letterSpacing = tracking.em,
    fontFeatureSettings = FEATURES,
    platformStyle = tight,
)

private fun display(size: Float, line: Float, weight: Int = 550) = TextStyle(
    fontFamily = InterDisplay,
    fontSize = size.sp,
    lineHeight = (size * line).sp,
    fontWeight = FontWeight(weight),
    letterSpacing = (-0.035).em,
    fontFeatureSettings = FEATURES,
    platformStyle = tight,
)

/** Every size the screens use, from the design's one type scale, so a change here moves all of them together. */
object Type {
    val hero = display(32f, 1.15f)
    val largeTitle = display(28f, 1.15f)
    val title = display(20f, 1.2f)
    val sheetTitle = display(18f, 1.2f)
    val metric = display(20f, 1.2f)
    val lede = text(14.5f, 1.45f)
    val section = text(13f, 1.4f, 500)
    val label = text(12.5f, 1.3f, 500)
    val body = text(15f, 1.4f)
    val rowTitle = text(15f, 1.4f, 500)
    val secondary = text(13f, 1.4f)
    val tileName = text(15.5f, 1.3f, 600, -0.012f)
    val tileSub = text(13.5f, 1.4f)
    val tileTime = text(12.5f, 1.3f)
    val input = text(15f, 1.4f)
    val proseHeading = text(15f, 1.4f, 600)
    val prose = text(15f, 1.4f)
    val button = text(15f, 1.3f, 500)
    val code = TextStyle(fontFamily = Mono, fontSize = 13.sp, lineHeight = 22.sp, platformStyle = tight)
}
