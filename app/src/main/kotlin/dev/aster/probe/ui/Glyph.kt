package dev.aster.probe.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** The mockups' icons, path for path: 24-unit box, 2-unit round stroke, no fill. Tint sets the colour. */
object Glyph {
    val close = stroked("close", "M18 6 6 18M6 6l12 12")
    val chevron = stroked("chevron", "m9 6 6 6-6 6")
    val stop = stroked("stop", "M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z")
    val play = stroked("play", "M7 4v16l13-8z")
    val back = stroked("back", "m15 18-6-6 6-6")
    val up = stroked("up", "m5 12 7-7 7 7", "M12 19V5")
    val sliders = line("sliders", "M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4")
    val power = line("power", "M12 2v10", "M18.4 6.6a9 9 0 1 1-12.77.04")
    val clock = line("clock", "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "M12 7v5l3 2")
    val shield = line("shield", "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z", "m9 12 2 2 4-4")
    val stopCircle = line("stopCircle", "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z", "M10 9h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1Z")
    val sparkle = line("sparkle", "M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0l1.58 6.14a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96l-6.14 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0zM20 3v4M22 5h-4")
    val eye = line("eye", "M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0", "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z")
    val hand = line("hand", "M22 14a8 8 0 0 1-8 8M18 11v-1a2 2 0 0 0-4 0M14 10V9a2 2 0 0 0-4 0v1M10 9.5V4a2 2 0 0 0-4 0v10M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15")
    val lock = line("lock", "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z", "M7 11V7a5 5 0 0 1 10 0v4")
    val info = line("info", "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z", "M12 16v-4M12 8h.01")
    val chevronRight = line("chevronRight", "m9 18 6-6-6-6")
    val tick = line("tick", "M20 6 9 17l-5-5")
    val search = stroked("search", "M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z", "m20 20-3.5-3.5")
    val user = stroked("user", "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z", "M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1")
    val agent = stroked("agent", "M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4")
    val check = stroked("check", "m5 12 5 5L20 7")
    val settings = stroked(
        "settings",
        "M20 7h-9",
        "M14 17H5",
        "M17 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
        "M7 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
    )
    val caret = stroked("caret", "m6 9 6 6 6-6")
    val dash = stroked("dash", "M5 12h14")
    val error = stroked("error", "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "M12 8v4M12 16h.01")
    val trophy = stroked(
        "trophy",
        "M6 9H4.5a2.5 2.5 0 0 1 0-5H6",
        "M18 9h1.5a2.5 2.5 0 0 0 0-5H18",
        "M4 22h16",
        "M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22",
        "M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22",
        "M18 2H6v7a6 6 0 0 0 12 0V2Z",
    )

    private fun stroked(name: String, vararg paths: String) = build(name, 2f, paths)

    /** The design's own icons, drawn a touch finer than the older set. */
    private fun line(name: String, vararg paths: String) = build(name, 1.75f, paths)

    private fun build(name: String, width: Float, paths: Array<out String>): ImageVector {
        val builder = ImageVector.Builder(
            name = name,
            defaultWidth = 24.dp,
            defaultHeight = 24.dp,
            viewportWidth = 24f,
            viewportHeight = 24f,
        )
        for (d in paths) {
            builder.addPath(
                pathData = addPathNodes(d),
                stroke = SolidColor(Color.White),
                strokeLineWidth = width,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            )
        }
        return builder.build()
    }
}
