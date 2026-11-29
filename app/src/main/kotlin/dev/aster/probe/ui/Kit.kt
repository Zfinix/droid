package dev.aster.probe.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp

private val WellShape = RoundedCornerShape(30.dp)
private val TileShape = RoundedCornerShape(22.dp)

/** A light grey well that holds white tiles, the way the home screen and the pickers stack their choices. */
@Composable
fun TileStack(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(WellShape)
            .background(Ink.well)
            .border(0.5.dp, Ink.edge, WellShape)
            .padding(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        content = content,
    )
}

/** One white tile in a [TileStack]: a hairline edge and a soft shadow, so it reads as something to press. */
@Composable
fun Tile(onClick: (() -> Unit)?, modifier: Modifier = Modifier, minHeight: Dp = 68.dp, content: @Composable RowScope.() -> Unit) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = minHeight)
            .shadow(3.dp, TileShape, ambientColor = Color.Black.copy(alpha = 0.06f), spotColor = Color.Black.copy(alpha = 0.08f))
            .clip(TileShape)
            .background(Ink.tile)
            .border(0.5.dp, Ink.edge, TileShape)
            .then(if (onClick != null) Modifier.pressable(onClick) else Modifier)
            .padding(start = 11.dp, top = 11.dp, end = 14.dp, bottom = 11.dp),
        horizontalArrangement = Arrangement.spacedBy(13.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content,
    )
}

/** A tile's name, an optional pill beside it, and one line under it. */
@Composable
fun RowScope.TileText(name: String, sub: String?, trailing: @Composable (() -> Unit)? = null) {
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = name,
                style = Type.tileName,
                color = Ink.text,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            trailing?.invoke()
        }
        if (!sub.isNullOrEmpty()) {
            Text(text = sub, style = Type.tileSub, color = Ink.dim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** A short word in a pill with a hairline ring, for a state that needs a glance, like "Needs you". */
@Composable
fun Pill(text: String) {
    Text(
        text = text,
        style = Type.label.copy(fontWeight = androidx.compose.ui.text.font.FontWeight(600)),
        color = Ink.dim,
        maxLines = 1,
        modifier = Modifier
            .clip(CircleShape)
            .border(1.dp, Ink.pillEdge, CircleShape)
            .padding(horizontal = 8.dp, vertical = 3.dp),
    )
}

/** A state in its own colour on a pale wash of it, like "On" for a permission that is granted. */
@Composable
fun Badge(text: String, color: Color, modifier: Modifier = Modifier) {
    Text(
        text = text,
        style = Type.label.copy(fontSize = androidx.compose.ui.unit.TextUnit(12f, androidx.compose.ui.unit.TextUnitType.Sp)),
        color = color,
        maxLines = 1,
        modifier = modifier
            .clip(CircleShape)
            .background(color.copy(alpha = 0.12f))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    )
}

/** The design's switch: a short pill track and a white knob, blue when on. */
@Composable
fun Toggle(on: Boolean, modifier: Modifier = Modifier) {
    val track by animateColorAsState(if (on) Ink.accent else Ink.track, label = "track")
    val knob by animateDpAsState(if (on) 18.dp else 0.dp, label = "knob")
    Box(
        modifier = modifier
            .width(42.dp)
            .height(24.dp)
            .clip(CircleShape)
            .background(track)
            .padding(3.dp),
    ) {
        Box(
            modifier = Modifier
                .offset { IntOffset(knob.roundToPx(), 0) }
                .size(18.dp)
                .shadow(1.5.dp, CircleShape)
                .clip(CircleShape)
                .background(Color.White),
        )
    }
}

/** Two or three ways to see the same thing, the chosen one on a raised chip that slides to it. */
@Composable
fun Segmented(options: List<String>, chosen: String, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val index = options.indexOf(chosen).coerceAtLeast(0)
    val place by animateFloatAsState(index.toFloat(), spring(dampingRatio = 0.85f, stiffness = 500f), label = "segment")
    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(Ink.surface)
            .padding(3.dp),
    ) {
        val width = maxWidth / options.size
        Box(
            Modifier
                .offset { IntOffset((width * place).roundToPx(), 0) }
                .width(width)
                .height(32.dp)
                .shadow(1.5.dp, RoundedCornerShape(10.dp))
                .clip(RoundedCornerShape(10.dp))
                .background(Ink.raised),
        )
        Row(Modifier.fillMaxWidth()) {
            options.forEach { option ->
                val tint by animateColorAsState(if (option == chosen) Ink.text else Ink.faint, label = "segmentText")
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(32.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .pressable { onPick(option) },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(text = option, style = Type.label.copy(fontSize = Type.secondary.fontSize), color = tint)
                }
            }
        }
    }
}

/** The first line of a page: the way back, then an optional title, and an onboarding step's place in the three. */
@Composable
fun TopBar(onBack: (() -> Unit)?, title: String? = null, step: Int = 0, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(56.dp)
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            Box(Modifier.size(44.dp).clip(CircleShape).pressable(onBack), contentAlignment = Alignment.Center) {
                Icon(Glyph.back, contentDescription = "Back", tint = Ink.text, modifier = Modifier.size(24.dp))
            }
        }
        if (title != null) Text(text = title, style = Type.title, color = Ink.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (step > 0) {
            Spacer(Modifier.weight(1f))
            Row(Modifier.padding(end = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                for (i in 1..3) {
                    Box(
                        Modifier
                            .width(20.dp)
                            .height(4.dp)
                            .clip(RoundedCornerShape(2.dp))
                            .background(if (i <= step) Ink.accent else Ink.line),
                    )
                }
            }
        }
    }
}

/** The design's message box: a grey pill with the round send button at its end. */
@Composable
fun AskBox(hint: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 44.dp)
            .clip(RoundedCornerShape(22.dp))
            .background(Ink.surface)
            .pressable(onClick)
            .padding(start = 16.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text = hint, style = Type.body, color = Ink.faint, modifier = Modifier.weight(1f))
        SendDot(enabled = true)
    }
}

/** The round blue arrow that sends, grey while there is nothing to send. */
@Composable
fun SendDot(enabled: Boolean, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .size(32.dp)
            .clip(CircleShape)
            .background(if (enabled) Ink.accent else Ink.line),
        contentAlignment = Alignment.Center,
    ) {
        Icon(Glyph.up, contentDescription = null, tint = if (enabled) Ink.onAccent else Ink.faint, modifier = Modifier.size(16.dp))
    }
}

/** A line icon in the design's 24 box at 1.75 stroke, drawn in the text colour. */
@Composable
fun LineIcon(icon: ImageVector, modifier: Modifier = Modifier, size: Dp = 18.dp, tint: Color = Ink.text) {
    Icon(icon, contentDescription = null, tint = tint, modifier = modifier.size(size))
}
