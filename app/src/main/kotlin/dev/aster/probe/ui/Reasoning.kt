package dev.aster.probe.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.aster.probe.Entry

private val Rail = RoundedCornerShape(14.dp)
private const val OPEN_AFTER_MS = 300L

/** Text that shimmers while the work it names is still running, and sits still once it is done. */
@Composable
fun Shimmer(text: String, active: Boolean, style: TextStyle, color: Color, modifier: Modifier = Modifier) {
    if (!active) {
        Text(text = text, style = style, color = color, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = modifier)
        return
    }
    val sweep by rememberInfiniteTransition(label = "shimmer").animateFloat(
        initialValue = -1f,
        targetValue = 2f,
        animationSpec = infiniteRepeatable(tween(1600, easing = LinearEasing), RepeatMode.Restart),
        label = "sweep",
    )
    val base = Ink.faint
    val brush = Brush.linearGradient(
        colors = listOf(base, color, base),
        start = Offset(sweep * 600f - 300f, 0f),
        end = Offset(sweep * 600f, 0f),
    )
    Text(text = text, style = style.copy(brush = brush), maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = modifier)
}

/** A chevron that points right when folded and down when open, turning on a spring. */
@Composable
private fun Fold(open: Boolean, size: androidx.compose.ui.unit.Dp = 16.dp) {
    val turn by animateFloatAsState(if (open) 0f else -90f, spring(dampingRatio = 0.8f, stiffness = 500f), label = "fold")
    Icon(Glyph.caret, contentDescription = null, tint = Ink.faint, modifier = Modifier.size(size).rotate(turn))
}

/**
 * The model's reasoning as one quiet line, "Thinking" while it thinks and
 * "Thought" after, folded until tapped and then shown on a rail.
 */
@Composable
fun ThoughtFold(text: String, active: Boolean) {
    var open by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .pressable { open = !open }
                .padding(vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Shimmer(if (active) "Thinking" else "Thought", active, Type.secondary.copy(fontSize = 14.sp, fontWeight = FontWeight(500)), Ink.dim)
            Fold(open, 13.dp)
        }
        AnimatedVisibility(open, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
            val line = Ink.line
            Text(
                text = text.trim(),
                style = Type.secondary.copy(lineHeight = 20.sp),
                color = Ink.faint,
                modifier = Modifier
                    .padding(top = 4.dp, bottom = 4.dp)
                    .drawBehind { drawRect(line, size = androidx.compose.ui.geometry.Size(2.dp.toPx(), size.height)) }
                    .padding(start = 16.dp),
            )
        }
    }
}

/** What came of a step, in words; the raw result stays in its Output. */
fun stepNote(call: Entry.Call): String {
    val summary = call.summary.trim()
    return when {
        call.status == Entry.Status.ERROR -> summary
        call.status == Entry.Status.NO_CHANGE -> "Nothing changed"
        call.tool == "open" || call.tool == "shot" -> ""
        summary.startsWith("changed ") -> "The screen changed"
        summary.startsWith("receipt: refused (") -> summary.removePrefix("receipt: refused (").substringBeforeLast(")").replaceFirstChar { it.uppercase() }
        else -> Regex("""^(\d+) elements""").find(summary)?.let { "${it.groupValues[1]} things on screen" } ?: summary
    }
}

/** What a step did, in words: "Tapped Search", "Opened Uber Eats", "Read the screen". */
fun stepTitle(call: Entry.Call): String {
    val arg = call.arg.trim()
    fun with(base: String) = if (arg.isEmpty()) base else "$base $arg"
    fun quoted(base: String) = if (arg.isEmpty()) base else "$base “${arg.removeSurrounding("\"")}”"
    return when (call.tool) {
        "map" -> "Read the screen"
        "shot" -> "Took a screenshot"
        "ocr" -> "Read the text on screen"
        "marks" -> "Marked what it can tap"
        "tap" -> if (Regex("""\d+\s*,\s*\d+""").matches(arg)) "Tapped the screen" else with("Tapped")
        "press" -> with("Pressed")
        "key" -> with("Pressed")
        "type" -> quoted("Typed")
        "swipe" -> with("Swiped")
        "scroll" -> with("Scrolled")
        "open" -> with("Opened").let { plain -> Regex("""opening (.+?) \(""").find(call.summary)?.let { "Opened ${it.groupValues[1]}" } ?: plain }
        "url" -> "Opened a link"
        "search" -> quoted("Searched")
        "wait" -> "Waited for the screen"
        "quicksettings" -> "Opened quick settings"
        "settings" -> with("Opened settings")
        "notifications" -> "Read notifications"
        "alerts" -> "Checked alerts"
        "sms" -> "Read messages"
        "volume" -> with("Set the volume")
        "media" -> with("Controlled media")
        "timer" -> with("Set a timer")
        "place" -> with("Looked up")
        "notes" -> "Checked notes"
        "python" -> "Ran Python"
        "run_command", "sh" -> "Ran a command"
        else -> {
            val words = call.tool.replace('_', ' ').replace('-', ' ').trim()
            with(words.replaceFirstChar { it.uppercase() })
        }
    }
}

private enum class Kind(val color: Color, val glyph: ImageVector?) {
    LOOK(Color(0xFF0A6CF0), null),
    TOUCH(Color(0xFF8E5CF7), Glyph.hand),
    APP(Color(0xFF22B357), Glyph.chevronRight),
    WORK(Color(0xFF6E6E73), Glyph.chevronRight),
}

private fun kindOf(tool: String): Kind = when (tool) {
    "map", "shot", "ocr", "marks", "notifications", "alerts", "sms", "notes", "wait" -> Kind.LOOK
    "tap", "press", "key", "type", "swipe", "scroll" -> Kind.TOUCH
    "open", "url", "search", "quicksettings", "settings", "volume", "media", "timer", "place" -> Kind.APP
    else -> Kind.WORK
}

/** A step's small mark: blue for looking, purple for touching, green for apps, grey for everything else. */
@Composable
private fun Mark(tool: String, ring: Color? = null) {
    val kind = kindOf(tool)
    val shape = if (kind == Kind.LOOK) CircleShape else RoundedCornerShape(5.dp)
    Box(
        modifier = Modifier
            .size(16.dp)
            .then(if (ring != null) Modifier.border(1.5.dp, ring, shape) else Modifier)
            .clip(shape)
            .background(kind.color),
        contentAlignment = Alignment.Center,
    ) {
        if (kind.glyph == null) {
            Box(Modifier.size(6.dp).clip(CircleShape).background(Color.White))
        } else {
            Icon(kind.glyph, contentDescription = null, tint = Color.White, modifier = Modifier.size(10.dp))
        }
    }
}

@Composable
private fun Status(call: Entry.Call) {
    Box(Modifier.size(16.dp), contentAlignment = Alignment.Center) {
        when (call.status) {
            Entry.Status.PENDING -> CircularProgressIndicator(modifier = Modifier.size(13.dp), strokeWidth = 1.5.dp, color = Ink.faint)
            Entry.Status.ERROR -> Icon(Glyph.error, contentDescription = "Failed", tint = Ink.red, modifier = Modifier.size(16.dp))
            else -> Icon(Glyph.tick, contentDescription = "Done", tint = Ink.live, modifier = Modifier.size(16.dp))
        }
    }
}

private fun seconds(ms: Long?): String = when {
    ms == null -> ""
    ms < 1000 -> "${ms}ms"
    else -> "%.1fs".format(ms / 1000.0)
}

/** One row per distinct step: the same step with the same result twice reads "Read the screen ×2". */
private data class Row(val call: Entry.Call, val title: String, val count: Int)

private fun collapse(calls: List<Entry.Call>): List<Row> {
    val rows = LinkedHashMap<String, Row>()
    for (call in calls) {
        val title = stepTitle(call)
        val key = "$title\u0000${call.summary}\u0000${call.status == Entry.Status.PENDING}"
        val seen = rows[key]
        rows[key] = if (seen == null) Row(call, title, 1) else seen.copy(count = seen.count + 1)
    }
    return rows.values.toList()
}

/**
 * The steps one answer took, folded into a single line: their marks, then the
 * step running now, or "Used 6 steps" once done. It opens by itself while
 * Droid works, so progress shows, and each step opens to what ran and what
 * came back.
 */
@Composable
fun StepsCard(calls: List<Entry.Call>, working: Boolean) {
    if (calls.isEmpty()) return
    var chosen by remember { mutableStateOf<Boolean?>(null) }
    var settled by remember { mutableStateOf(false) }
    var row by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(working) {
        settled = false
        if (working) {
            kotlinx.coroutines.delay(OPEN_AFTER_MS)
            settled = true
        }
    }
    val rows = collapse(calls)
    val current = rows.lastOrNull { it.call.status == Entry.Status.PENDING } ?: rows.last()
    val open = chosen ?: (working && settled)
    val failed = rows.count { it.call.status == Entry.Status.ERROR }
    val marks = calls.map { kindOf(it.tool) }.distinct().take(3)
    val ground = Ink.surface
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(Rail)
            .background(ground),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 42.dp)
                .pressable { chosen = !open }
                .padding(horizontal = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row {
                marks.forEachIndexed { i, kind ->
                    Box(Modifier.offset(x = (-4 * i).dp)) {
                        Mark(calls.first { kindOf(it.tool) == kind }.tool, ring = ground)
                    }
                }
            }
            Shimmer(
                text = if (working) current.title else "Used ${calls.size} ${if (calls.size == 1) "step" else "steps"}",
                active = working,
                style = Type.body,
                color = Ink.text,
                modifier = Modifier.weight(1f).offset(x = (-4 * (marks.size - 1)).dp),
            )
            if (failed > 0) Text(text = "$failed failed", style = Type.secondary, color = Ink.red)
            Fold(open)
        }
        AnimatedVisibility(open, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
            Column(Modifier.padding(bottom = 4.dp)) {
                rows.forEachIndexed { i, step ->
                    StepRow(step, open = row == i) { row = if (row == i) null else i }
                }
            }
        }
    }
}

@Composable
private fun StepRow(step: Row, open: Boolean, onToggle: () -> Unit) {
    val call = step.call
    val detail = call.command != null || call.output.isNotEmpty() || call.arg.isNotEmpty()
    Column(Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 38.dp)
                .then(if (detail) Modifier.pressable(onToggle) else Modifier)
                .padding(horizontal = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Mark(call.tool)
            Column(Modifier.weight(1f).padding(vertical = 7.dp), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Shimmer(
                    text = if (step.count > 1) "${step.title} ×${step.count}" else step.title,
                    active = call.status == Entry.Status.PENDING,
                    style = Type.body,
                    color = Ink.text,
                )
                val note = stepNote(call)
                if (note.isNotEmpty() && call.status != Entry.Status.PENDING) {
                    Text(text = note, style = Type.secondary, color = Ink.faint, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            val time = seconds(call.durationMs)
            if (time.isNotEmpty()) Text(text = time, style = Type.secondary, color = Ink.faint)
            Status(call)
            if (detail) Fold(open)
        }
        AnimatedVisibility(open, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
            Column(
                modifier = Modifier.padding(start = 36.dp, end = 12.dp, top = 2.dp, bottom = 12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                val input = listOfNotNull(call.command, call.arg.ifEmpty { null }).firstOrNull()
                if (input != null) Section("Input", input)
                when {
                    call.output.isNotEmpty() -> Section("Output", call.output)
                    call.status == Entry.Status.PENDING -> Text(text = "Waiting for the result", style = Type.secondary, color = Ink.faint)
                    else -> Text(text = "No output", style = Type.secondary, color = Ink.faint)
                }
            }
        }
    }
}

@Composable
private fun Section(title: String, text: String) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(text = title, style = Type.secondary.copy(fontWeight = androidx.compose.ui.text.font.FontWeight(500)), color = Ink.dim)
        Box(
            Modifier
                .fillMaxWidth()
                .heightIn(max = 200.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(Ink.tile)
                .verticalScroll(rememberScrollState())
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 10.dp, vertical = 8.dp),
        ) {
            Text(text = text.trim(), style = Type.code.copy(fontSize = Type.secondary.fontSize, lineHeight = Type.secondary.lineHeight), color = Ink.text)
        }
    }
}
