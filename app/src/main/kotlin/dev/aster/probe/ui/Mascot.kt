package dev.aster.probe.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** What the agent is up to, shown on the mascot's face and in its colour. */
enum class Mood(val color: Color) {
    IDLE(Color(0xFF0A6CF0)),
    WORKING(Color(0xFF0A6CF0)),
    NEEDS_YOU(Color(0xFFFF8A00)),
    DONE(Color(0xFF22B357)),
    HAPPY(Color(0xFF8E5CF7)),
    OOPS(Color(0xFFE5484D)),
    SLEEP(Color(0xFF8E8E93)),
}

/**
 * Prompt, Droid's mascot: a rounded terminal on two feet whose face is a
 * prompt and a cursor. Drawn as vectors on the same 160 by 142 grid as the
 * website's, so it stays sharp at every size.
 */
@Composable
fun Mascot(mood: Mood, size: Dp, modifier: Modifier = Modifier, tint: Color? = null) {
    val body by animateColorAsState(tint ?: mood.color, animationSpec = tween(300), label = "body")
    val loop = rememberInfiniteTransition(label = "mascot")
    val cursor by loop.animateFloat(
        initialValue = 1f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            keyframes {
                durationMillis = 1300
                1f at 900
                0.15f at 1000
                0.15f at 1220
            },
        ),
        label = "cursor",
    )
    val phase by loop.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1100, easing = LinearEasing), RepeatMode.Restart),
        label = "dots",
    )
    Canvas(modifier.size(size, size * 142f / 160f)) {
        val k = this.size.width / 160f
        withTransform({ scale(k, k, Offset.Zero); translate(-20f, -40f) }) {
            drawRoundRect(body, Offset(60f, 150f), Size(26f, 28f), CornerRadius(11f))
            drawRoundRect(body, Offset(114f, 150f), Size(26f, 28f), CornerRadius(11f))
            drawRoundRect(body, Offset(24f, 44f), Size(152f, 118f), CornerRadius(34f))
            withTransform({ translate(101f, 103f); scale(1.14f, 1.14f, Offset.Zero); translate(-101f, -102f) }) {
                face(mood, cursor, phase)
            }
        }
    }
}

private fun DrawScope.line(vararg points: Float) {
    val path = Path()
    path.moveTo(points[0], points[1])
    var i = 2
    while (i < points.size) {
        path.lineTo(points[i], points[i + 1])
        i += 2
    }
    drawPath(path, Color.White, style = Stroke(width = 9f, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

private fun DrawScope.face(mood: Mood, cursor: Float, phase: Float) {
    when (mood) {
        Mood.IDLE -> {
            line(72f, 87f, 88f, 102f, 72f, 117f)
            drawRoundRect(Color.White.copy(alpha = cursor), Offset(113f, 86f), Size(18f, 32f), CornerRadius(4f))
        }
        Mood.WORKING -> {
            line(68f, 87f, 84f, 102f, 68f, 117f)
            for (i in 0..2) {
                val wave = kotlin.math.sin(((phase - i * 0.14f) * 2f * Math.PI).toFloat()).coerceAtLeast(0f)
                drawCircle(Color.White, 4.8f, Offset(106f + i * 14f, 113f - 5f * wave))
            }
        }
        Mood.NEEDS_YOU -> {
            line(72f, 87f, 88f, 102f, 72f, 117f)
            drawRoundRect(Color.White, Offset(113f, 86f), Size(18f, 32f), CornerRadius(4f))
        }
        Mood.DONE -> {
            line(72f, 87f, 88f, 102f, 72f, 117f)
            line(109f, 103f, 118f, 112f, 135f, 92f)
        }
        Mood.HAPPY -> {
            line(67f, 109f, 80f, 94f, 93f, 109f)
            line(109f, 109f, 122f, 94f, 135f, 109f)
        }
        Mood.OOPS -> {
            line(71f, 93f, 89f, 111f)
            line(89f, 93f, 71f, 111f)
            line(113f, 93f, 131f, 111f)
            line(131f, 93f, 113f, 111f)
        }
        Mood.SLEEP -> {
            line(70f, 106f, 90f, 106f)
            line(112f, 106f, 132f, 106f)
        }
    }
}
