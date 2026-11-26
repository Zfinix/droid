package dev.aster.probe.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.aster.probe.Chat
import dev.aster.probe.Entry

/** Consecutive tool calls share one card, as they do in a session log; everything else stands alone. */
private sealed interface Shown {
    data class One(val item: Chat.Item) : Shown
    data class Tools(val tools: List<Chat.Tool>) : Shown
}

private fun group(items: List<Chat.Item>): List<Shown> {
    val out = mutableListOf<Shown>()
    for (item in items) {
        val last = out.lastOrNull()
        if (item is Chat.Tool && last is Shown.Tools) out[out.lastIndex] = Shown.Tools(last.tools + item)
        else out += if (item is Chat.Tool) Shown.Tools(listOf(item)) else Shown.One(item)
    }
    return out
}

/**
 * Talking to the agent without leaving the phone or signing up for anything.
 * Replies stream in as they are written, each action shows as a call card,
 * and what the agent wants a yes for waits here as buttons.
 */
@Composable
fun ChatScreen(
    items: List<Chat.Item>,
    title: String?,
    running: Boolean,
    open: Boolean,
    busy: Boolean,
    starting: Boolean,
    off: String?,
    keyboardBlocked: Boolean,
    screenOff: Boolean,
    restricted: Boolean,
    posting: Boolean,
    onSend: (String) -> Unit,
    onChatHere: () -> Unit,
    onScreen: () -> Unit,
    onAppInfo: () -> Unit,
    onPosting: () -> Unit,
    onStop: () -> Unit,
    onAnswer: (String, String?) -> Unit,
    onFresh: () -> Unit,
    onStart: () -> Unit,
    onKeyboard: () -> Unit,
    onBack: () -> Unit,
) {
    var draft by rememberSaveable { mutableStateOf("") }
    val list = rememberLazyListState()
    val shown = group(items)
    val tail = (items.lastOrNull() as? Chat.Said)?.text?.length ?: 0
    val atBottom = list.layoutInfo.visibleItemsInfo.lastOrNull()?.index
        ?.let { it >= list.layoutInfo.totalItemsCount - 2 } ?: true

    // Follow the reply as it streams, but let go once someone scrolls back to read.
    LaunchedEffect(shown.size, tail) {
        if (atBottom && shown.isNotEmpty()) list.scrollToItem(shown.lastIndex, Int.MAX_VALUE / 2)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Ink.ground)
            .safeDrawingPadding()
            .imePadding(),
    ) {
        val waiting = items.any { it is Chat.Ask && it.chosen == null }
        val mood = when {
            !running || off != null -> Mood.SLEEP
            waiting -> Mood.NEEDS_YOU
            busy || starting -> Mood.WORKING
            else -> Mood.IDLE
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(60.dp)
                .padding(start = 4.dp, end = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(44.dp).clip(CircleShape).pressable(onBack), contentAlignment = Alignment.Center) {
                Icon(Glyph.back, contentDescription = "Back", tint = Ink.text, modifier = Modifier.size(24.dp))
            }
            Mascot(mood, 34.dp)
            Column(Modifier.weight(1f).padding(start = 6.dp)) {
                Text(text = "Droid", style = Type.rowTitle.copy(fontWeight = FontWeight(600)), color = Ink.text)
                Text(
                    text = when {
                        mood == Mood.SLEEP -> "Not running"
                        waiting -> listOfNotNull(title, "needs you").joinToString(", ")
                        busy || starting -> title ?: "Working on it"
                        else -> "Running on your phone"
                    },
                    style = Type.secondary.copy(fontSize = 12.sp),
                    color = when (mood) {
                        Mood.NEEDS_YOU -> Ink.amber
                        Mood.IDLE -> Ink.live
                        else -> Ink.dim
                    },
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            when {
                busy -> SmallButton("Stop", Ink.red, onStop)
                items.isNotEmpty() -> SmallButton("New chat", Ink.text, onFresh)
            }
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
        ) {
            LazyColumn(
                state = list,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                items(shown.size) { i ->
                    when (val row = shown[i]) {
                        is Shown.Tools -> ToolCard(row.tools)
                        is Shown.One -> ChatItem(row.item, onAnswer)
                    }
                }
                if (starting || busy && items.lastOrNull().let { it is Chat.Said && !it.agent }) {
                    item {
                        Text(
                            text = if (starting) "Starting the agent" else "Thinking",
                            style = Type.secondary,
                            color = Ink.faint,
                            modifier = Modifier.padding(horizontal = 4.dp, vertical = 6.dp),
                        )
                    }
                }
            }
            when {
                off != null -> EmptyState(title = "The chat is off", detail = off)
                !running -> EmptyState(
                    title = "The agent is not running",
                    detail = "Start it to chat. It keeps running when you leave the app.",
                )
                items.isEmpty() && !starting -> Column(
                    modifier = Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.Center,
                ) {
                    EmptyState(
                        title = "Ask Droid to do something",
                        detail = "It uses this phone the way you would: it opens apps, reads the screen, taps " +
                            "and types. It asks you before anything risky.",
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    if (open) Starters(onSend, Modifier.padding(horizontal = Gutter, vertical = 16.dp))
                }
            }
        }
        if (off == null && screenOff) {
            Banner("Screen access is off, so Droid can talk but cannot use the phone. Tap to turn it on.", onScreen)
            if (restricted) RestrictedHelp("Droid", onAppInfo, Modifier.padding(horizontal = Gutter, vertical = 4.dp))
        }
        if (off == null && !posting && items.isNotEmpty()) {
            Banner("Turn on notifications so Droid can tell you when it is done or needs a yes. Tap to allow.", onPosting)
        }
        if (keyboardBlocked) {
            Banner("The Droid keyboard is chosen, and it has no keys. Tap here to type with your own keyboard.", onKeyboard)
        }
        if (off != null) {
            PrimaryButton(
                text = "Chat in this app instead",
                onClick = onChatHere,
                modifier = Modifier.padding(start = Gutter, end = Gutter, top = 8.dp, bottom = Gutter),
            )
        } else if (!running) {
            AgentButton(
                running = false,
                onToggle = onStart,
                modifier = Modifier.padding(start = Gutter, end = Gutter, top = 8.dp, bottom = Gutter),
            )
        } else {
            Composer(
                draft = draft,
                onDraft = { draft = it },
                enabled = open,
                busy = busy,
                onSend = {
                    onSend(draft)
                    draft = ""
                },
                onStop = onStop,
            )
        }
    }
}

/** One line above the composer that says what is missing and is itself the way to fix it. */
@Composable
private fun Banner(text: String, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .padding(horizontal = 12.dp, vertical = 4.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Ink.accent.copy(alpha = 0.07f))
            .pressable(onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(Glyph.info, contentDescription = null, tint = Ink.accent, modifier = Modifier.size(18.dp))
        Text(text = text, style = Type.secondary, color = Ink.text)
    }
}

/** Things to ask on day one, so an empty chat is one tap from a first task. */
val StarterPrompts = listOf(
    "Turn on dark mode",
    "What is on my calendar tomorrow?",
    "Set an alarm for 7:30 tomorrow",
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Starters(onSend: (String) -> Unit, modifier: Modifier = Modifier) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        StarterPrompts.forEach { prompt ->
            Text(
                text = prompt,
                style = Type.secondary.copy(fontWeight = FontWeight(500)),
                color = Ink.dim,
                modifier = Modifier
                    .clip(CircleShape)
                    .background(Ink.surface)
                    .pressable { onSend(prompt) }
                    .padding(horizontal = 12.dp, vertical = 8.dp),
            )
        }
    }
}

@Composable
private fun ChatItem(item: Chat.Item, onAnswer: (String, String?) -> Unit) {
    when (item) {
        is Chat.Said -> MessageBubble(markdown(item.text), item.agent)
        is Chat.Thought -> Thought(item.text)
        is Chat.Plan -> PlanCard(item.steps)
        is Chat.Ask -> AskCard(item, onAnswer)
        is Chat.Notice -> EventRow(
            icon = if (item.error) Glyph.error else Glyph.dash,
            text = item.text,
            time = "",
            error = item.error,
            detail = null,
        )
        is Chat.Tool -> ToolCard(listOf(item))
    }
}

/** The steps Droid took, folded into one grey line with the latest one named; a tap opens every step. */
@Composable
private fun ToolCard(tools: List<Chat.Tool>) {
    var open by remember { mutableStateOf(false) }
    val last = tools.last().call
    val (mark, tint) = when {
        tools.any { it.call.status == Entry.Status.ERROR } -> Glyph.error to Ink.red
        last.status == Entry.Status.PENDING -> Glyph.dash to Ink.faint
        else -> Glyph.tick to Ink.live
    }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Ink.surface),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .pressable { open = !open }
                .padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(mark, contentDescription = null, tint = tint, modifier = Modifier.size(15.dp))
            Text(
                text = last.summary.ifBlank { "${last.tool} ${last.arg}".trim() },
                style = Type.secondary,
                color = Ink.dim,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            Text(text = if (tools.size == 1) "1 step" else "${tools.size} steps", style = Type.secondary, color = Ink.faint)
            Icon(if (open) Glyph.caret else Glyph.chevronRight, contentDescription = null, tint = Ink.faint, modifier = Modifier.size(14.dp))
        }
        if (open) tools.forEach { CallCard(it.call, query = "") }
    }
}

/** The agent thinking aloud: two quiet lines, the rest a tap away. */
@Composable
private fun Thought(text: String) {
    var open by remember { mutableStateOf(false) }
    Text(
        text = text.trim(),
        style = Type.secondary,
        color = Ink.faint,
        maxLines = if (open) Int.MAX_VALUE else 2,
        overflow = TextOverflow.Ellipsis,
        modifier = Modifier
            .fillMaxWidth()
            .pressable { open = !open }
            .padding(horizontal = 2.dp, vertical = 4.dp),
    )
}

@Composable
private fun PlanCard(steps: List<Chat.Step>) {
    GroupCard {
        steps.forEachIndexed { i, step ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 9.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                when (step.status) {
                    "completed" -> Icon(Glyph.check, contentDescription = null, tint = Ink.live, modifier = Modifier.size(14.dp))
                    "in_progress" -> Box(Modifier.size(14.dp), contentAlignment = Alignment.Center) { Dot(Ink.accent) }
                    else -> Icon(Glyph.dash, contentDescription = null, tint = Ink.faint, modifier = Modifier.size(14.dp))
                }
                Text(
                    text = step.text,
                    style = Type.secondary,
                    color = if (step.status == "completed") Ink.dim else Ink.text,
                )
            }
            if (i < steps.lastIndex) RowDivider()
        }
    }
}

/**
 * What the agent will not do without a yes, with its answers as buttons. A
 * reject option is drawn plainly, so the button that spends or sends is the
 * one that stands out and is never pressed by mistake for the other.
 */
@Composable
private fun AskCard(ask: Chat.Ask, onAnswer: (String, String?) -> Unit) {
    var whole by remember(ask.key) { mutableStateOf(false) }
    var cut by remember(ask.key) { mutableStateOf(false) }
    Column(
        modifier = Modifier
            .padding(top = 4.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(Ink.surface)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(text = ask.title, style = Type.rowTitle.copy(fontSize = 16.sp, fontWeight = FontWeight(600)), color = Ink.text)
        if (ask.body.isNotBlank()) {
            Column {
                Text(
                    text = ask.body.trim(),
                    style = Type.secondary,
                    color = Ink.dim,
                    maxLines = if (whole) Int.MAX_VALUE else ASK_LINES,
                    overflow = TextOverflow.Ellipsis,
                    onTextLayout = { if (!whole) cut = it.hasVisualOverflow },
                )
                if (cut || whole) {
                    Text(
                        text = if (whole) "Show less" else "Show all of it",
                        style = Type.secondary,
                        color = Ink.accent,
                        modifier = Modifier
                            .pressable { whole = !whole }
                            .padding(top = 8.dp),
                    )
                }
            }
        }
        if (ask.chosen != null) {
            Text(text = ask.chosen, style = Type.secondary, color = Ink.faint)
        } else if (ask.options.size <= 2) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ask.options.forEach { option ->
                    Choice(option.name, !option.kind.startsWith("reject"), Modifier.weight(1f)) { onAnswer(ask.key, option.id) }
                }
            }
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ask.options.forEach { option ->
                    Choice(option.name, !option.kind.startsWith("reject"), Modifier.fillMaxWidth()) { onAnswer(ask.key, option.id) }
                }
            }
        }
    }
}

/** An answer to an ask: blue for the one that goes ahead, white for the rest, so a yes is never pressed by mistake. */
@Composable
private fun Choice(text: String, strong: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    Box(
        modifier = modifier
            .height(44.dp)
            .then(if (strong) Modifier else Modifier.shadow(1.dp, shape))
            .clip(shape)
            .background(if (strong) Ink.accent else Ink.tile)
            .pressable(onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(text = text, style = Type.button, color = if (strong) Ink.onAccent else Ink.text, maxLines = 1)
    }
}

/** A small rounded button for the header: Stop in red, New chat in the text colour. */
@Composable
private fun SmallButton(text: String, color: androidx.compose.ui.graphics.Color, onClick: () -> Unit) {
    Text(
        text = text,
        style = Type.secondary.copy(fontWeight = FontWeight(500)),
        color = color,
        modifier = Modifier
            .clip(RoundedCornerShape(12.dp))
            .background(Ink.surface)
            .pressable(onClick)
            .padding(horizontal = 12.dp, vertical = 7.dp),
    )
}

/**
 * The message field and the one button beside it. While a turn runs and the
 * field is empty the button stops the agent; with words in it, it sends them
 * into the turn already running.
 */
@Composable
private fun Composer(
    draft: String,
    onDraft: (String) -> Unit,
    enabled: Boolean,
    busy: Boolean,
    onSend: () -> Unit,
    onStop: () -> Unit,
) {
    val stopping = busy && draft.isBlank()
    val ready = stopping || enabled && draft.isNotBlank()
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = 12.dp, end = 12.dp, top = 8.dp, bottom = 12.dp)
            .clip(RoundedCornerShape(22.dp))
            .background(Ink.surface)
            .heightIn(min = 44.dp)
            .padding(start = 16.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        BasicTextField(
            value = draft,
            onValueChange = onDraft,
            textStyle = Type.input.copy(color = Ink.text),
            cursorBrush = SolidColor(Ink.accent),
            maxLines = 6,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            modifier = Modifier
                .weight(1f)
                .align(Alignment.CenterVertically)
                .padding(vertical = 5.dp),
            decorationBox = { field ->
                if (draft.isEmpty()) {
                    Text(
                        text = if (busy) "Add to what it's doing" else "Ask Droid to do something",
                        style = Type.input,
                        color = Ink.faint,
                    )
                }
                field()
            },
        )
        Box(
            modifier = Modifier
                .size(32.dp)
                .clip(CircleShape)
                .background(if (ready) (if (stopping) Ink.red else Ink.accent) else Ink.line)
                .pressable {
                    when {
                        stopping -> onStop()
                        ready -> onSend()
                    }
                },
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = if (stopping) Glyph.stop else Glyph.up,
                contentDescription = if (stopping) "Stop" else "Send",
                tint = if (ready) Ink.onAccent else Ink.faint,
                modifier = Modifier.size(16.dp),
            )
        }
    }
}

private const val ASK_LINES = 8
