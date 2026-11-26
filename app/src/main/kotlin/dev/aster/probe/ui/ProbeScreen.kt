package dev.aster.probe.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp

/** Something Droid is doing or did, as the home screen lists it: its face says how it went. */
data class HomeTask(
    val key: String,
    val mood: Mood,
    val name: String,
    val sub: String?,
    val time: String,
    val pill: String?,
    val onOpen: () -> Unit,
)

/** What Droid is doing, newest first, the switch that runs it, and a box to ask it for more. */
@Composable
fun ProbeScreen(
    tasks: List<HomeTask>,
    running: Boolean,
    onToggle: () -> Unit,
    onAsk: () -> Unit,
    onHistory: () -> Unit,
    onSettings: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Ink.ground)
            .safeDrawingPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(60.dp)
                .padding(start = 20.dp, end = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(text = "Droid", style = Type.largeTitle, color = Ink.text)
            Spacer(Modifier.weight(1f))
            Box(Modifier.size(44.dp).clip(CircleShape).pressable(onSettings), contentAlignment = Alignment.Center) {
                LineIcon(Glyph.sliders, size = 22.dp)
            }
        }
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(start = 20.dp, end = 20.dp, top = 10.dp, bottom = 12.dp),
        ) {
            TileStack {
                if (tasks.isEmpty()) {
                    Tile(onClick = onAsk) {
                        Mascot(if (running) Mood.IDLE else Mood.SLEEP, 42.dp)
                        TileText(
                            name = if (running) "Nothing yet" else "Droid is resting",
                            sub = if (running) "Ask it to do something below" else "Turn it on, then ask it anything",
                        )
                    }
                }
                tasks.forEach { task ->
                    Tile(onClick = task.onOpen) {
                        Mascot(task.mood, 42.dp)
                        TileText(task.name, task.sub) { task.pill?.let { Pill(it) } }
                        if (task.time.isNotEmpty()) {
                            Text(
                                text = task.time,
                                style = Type.tileTime,
                                color = Ink.faint,
                                modifier = Modifier.align(Alignment.Top).padding(top = 3.dp),
                            )
                        }
                    }
                }
                Tile(onClick = onHistory) {
                    IconSlot(Glyph.clock)
                    Text(text = "Everything it has done", style = Type.tileName, color = Ink.text, modifier = Modifier.weight(1f))
                    Chevron()
                }
                Tile(onClick = onToggle) {
                    IconSlot(Glyph.power)
                    Text(
                        text = if (running) "Droid is on" else "Droid is off",
                        style = Type.tileName,
                        color = Ink.text,
                        modifier = Modifier.weight(1f),
                    )
                    Toggle(running)
                }
            }
        }
        AskBox(
            hint = "Ask Droid to do something",
            onClick = onAsk,
            modifier = Modifier.padding(start = 12.dp, end = 12.dp, top = 8.dp, bottom = 16.dp),
        )
    }
}

/** A line icon centred where a tile's mascot would sit, so text in every tile lines up. */
@Composable
private fun IconSlot(icon: androidx.compose.ui.graphics.vector.ImageVector) {
    Box(Modifier.size(42.dp), contentAlignment = Alignment.Center) {
        LineIcon(icon, size = 20.dp)
    }
}
