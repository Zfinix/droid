package dev.aster.probe.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.unit.dp
import dev.aster.probe.Channel
import dev.aster.probe.Env
import dev.aster.probe.Install
import dev.aster.probe.Lan
import dev.aster.probe.Models
import dev.aster.probe.Onboarding
import dev.aster.probe.Onboarding.Step

/** Which switches the permissions step reads, fresh each time the screen comes back from Settings. */
data class Readiness(
    val screen: Boolean,
    val keyboard: Boolean,
    val listener: Boolean,
    val posting: Boolean,
    val battery: Boolean,
    /** Android 13+ will grey out the screen switch until "Allow restricted settings" is chosen. */
    val restricted: Boolean,
)

/** A door opened inside a step, so its own back arrow returns to the step's choices. */
private sealed interface Inside {
    data object Computer : Inside
    data object Keys : Inside
    data class Key(val provider: Models.Provider) : Inside
    data class Custom(val url: String) : Inside
    data object Telegram : Inside
    data object Photon : Inside
}

/**
 * The first run, one decision per screen: a brain, then the one switch it
 * needs. Every door works without an account, and the free models are the
 * button at the bottom, so the shortest path to a working agent is to keep
 * pressing it. The chat in the app is where to talk unless someone picks
 * another place, so that choice is a row, not a step.
 */
@Composable
fun OnboardingScreen(
    step: Step,
    providers: List<Models.Provider>,
    keys: Set<String>,
    brain: String?,
    channel: Channel,
    servers: List<Lan.Server>?,
    scanning: Boolean,
    onWifi: Boolean,
    busy: String?,
    problem: String?,
    readiness: Readiness,
    onStep: (Step) -> Unit,
    onFree: () -> Unit,
    onScanLan: () -> Unit,
    onServer: (Lan.Server, String) -> Unit,
    onKey: (Models.Provider, String, Boolean) -> Unit,
    onSignIn: () -> Unit,
    onCustom: (String, String, String, Boolean) -> Unit,
    onChannel: (Channel, Map<String, String>) -> Unit,
    onGrant: (GrantId) -> Unit,
    onAppInfo: () -> Unit,
    onPosting: () -> Unit,
    onBattery: () -> Unit,
    onScanCode: () -> Unit,
    onLink: (String) -> Unit,
    onClearProblem: () -> Unit,
    onFinish: () -> Unit,
) {
    var inside by remember(step) { mutableStateOf<Inside?>(null) }
    BackHandler(enabled = inside != null) {
        inside = when (inside) {
            is Inside.Key, is Inside.Custom -> Inside.Keys
            else -> null
        }
    }
    LaunchedEffect(inside) { onClearProblem() }
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Ink.ground)
            .safeDrawingPadding()
            .imePadding(),
    ) {
        if (step != Step.WELCOME) {
            TopBar(
                onBack = {
                    when (inside) {
                        null -> onStep(Onboarding.previous(step))
                        is Inside.Key, is Inside.Custom -> inside = Inside.Keys
                        else -> inside = null
                    }
                },
                step = when {
                    inside != null -> 0
                    step == Step.BRAIN -> 1
                    step == Step.PERMISSIONS -> 2
                    else -> 0
                },
            )
        }
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = if (step == Step.WELCOME) 24.dp else Gutter),
        ) {
            if (step != Step.WELCOME) {
                Text(text = title(step, inside), style = Type.largeTitle, color = Ink.text, modifier = Modifier.padding(top = 4.dp))
            }
            when (step) {
                Step.WELCOME -> Welcome()
                Step.BRAIN -> when (val at = inside) {
                    null -> Brains(busy, onFree, onOpen = { inside = it })
                    Inside.Computer -> Computer(servers, scanning, onWifi, onScanLan, onServer, onLink, onType = {
                        inside = Inside.Custom("http://")
                    })
                    Inside.Keys -> Keys(providers, keys, onOpen = { inside = it }, onSignIn = onSignIn, busy = busy, problem = problem)
                    is Inside.Key -> KeyEntry(at.provider, busy, problem, onKey, onLink)
                    is Inside.Custom -> Custom(at.url, busy, problem, onCustom)
                    else -> Unit
                }
                Step.TALK -> when (inside) {
                    null -> Talk(channel, onOpen = { inside = it }, onChannel = onChannel)
                    Inside.Telegram -> Telegram(onChannel, onLink)
                    Inside.Photon -> Photon(onChannel, onLink)
                    else -> Unit
                }
                Step.PERMISSIONS -> Permissions(
                    readiness,
                    channel,
                    onGrant,
                    onAppInfo,
                    onPosting,
                    onBattery,
                    onTalk = { onStep(Step.TALK) },
                )
            }
            if (problem != null && inside !is Inside.Key && inside !is Inside.Custom && inside != Inside.Keys) {
                Text(text = problem, style = Type.secondary, color = Ink.red, modifier = Modifier.padding(top = 12.dp))
            }
            Spacer(Modifier.height(16.dp))
        }
        Column(
            modifier = Modifier.padding(start = if (step == Step.WELCOME) 24.dp else Gutter, end = if (step == Step.WELCOME) 24.dp else Gutter, top = 8.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            when {
                step == Step.WELCOME -> {
                    PrimaryButton(text = "Get started", onClick = { onStep(Step.BRAIN) })
                    QuietButton(text = "I have a setup code", onClick = onScanCode)
                }
                step == Step.BRAIN && inside == null -> {
                    if (brain != null) QuietButton(text = "Keep my current model", onClick = { onStep(Step.PERMISSIONS) })
                    QuietButton(text = "Scan a setup code", onClick = onScanCode)
                }
                step == Step.TALK && inside == null -> {
                    QuietButton(text = "Keep my current choice", onClick = { onStep(Step.PERMISSIONS) })
                    QuietButton(text = "Only let my coding agents in", onClick = { onChannel(Channel.NONE, emptyMap()) })
                }
                step == Step.PERMISSIONS && !readiness.screen -> {
                    PrimaryButton(text = "Open Accessibility settings", onClick = { onGrant(GrantId.SCREEN) })
                    QuietButton(text = "Open App info", onClick = onAppInfo)
                }
                step == Step.PERMISSIONS -> PrimaryButton(
                    text = if (channel == Channel.NONE) "Finish" else "Start Droid",
                    onClick = onFinish,
                )
            }
        }
    }
}

private fun title(step: Step, inside: Inside?): String = when (inside) {
    Inside.Computer -> "Your computer's model"
    Inside.Keys -> "Sign in or use a key"
    is Inside.Key -> inside.provider.name
    is Inside.Custom -> "Any OpenAI-compatible address"
    Inside.Telegram -> "Telegram"
    Inside.Photon -> "iMessage and WhatsApp"
    null -> when (step) {
        Step.WELCOME -> ""
        Step.BRAIN -> "Choose a model"
        Step.PERMISSIONS -> "Let Droid use the screen"
        Step.TALK -> "Where to talk to it"
    }
}

@Composable
private fun Prose(text: String, modifier: Modifier = Modifier) {
    Text(text = text, style = Type.lede, color = Ink.dim, modifier = modifier.padding(top = 8.dp))
}

@Composable
private fun Welcome() {
    Column(
        modifier = Modifier.fillMaxWidth().padding(top = 72.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        Mascot(Mood.IDLE, 108.dp)
        Text(text = "Hi, I'm Droid.\nI use your apps for you.", style = Type.hero, color = Ink.text)
        Text(
            text = "Tell me what you need. I open the apps, tap, type, and come back when it's done.",
            style = Type.lede,
            color = Ink.dim,
        )
        Column(Modifier.padding(top = 10.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Promise(Glyph.shield, "Asks before it pays, sends or calls")
            Promise(Glyph.stopCircle, "Stop it any time")
            Promise(Glyph.sparkle, "Free to start, no account")
        }
        if (!Install.supported()) {
            Text(text = Install.UNSUPPORTED, style = Type.body, color = Ink.red)
        }
    }
}

@Composable
private fun Promise(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) { LineIcon(icon) }
        Text(text = text, style = Type.rowTitle, color = Ink.text)
    }
}

@Composable
private fun Logo(id: Int, size: androidx.compose.ui.unit.Dp, tinted: Boolean = false) {
    androidx.compose.foundation.Image(
        painter = androidx.compose.ui.res.painterResource(id),
        contentDescription = null,
        colorFilter = if (tinted) androidx.compose.ui.graphics.ColorFilter.tint(Ink.text) else null,
        modifier = Modifier.size(size),
    )
}

@Composable
private fun Brains(busy: String?, onFree: () -> Unit, onOpen: (Inside) -> Unit) {
    Prose("The model does the thinking. You can change it any time.", Modifier.padding(bottom = 18.dp))
    TileStack {
        PickDetail(
            name = "Try it free",
            detail = busy ?: "No account. The trial service keeps logs, so keep private apps out of it.",
            onClick = { if (busy == null) onFree() },
        ) { Mascot(Mood.IDLE, 42.dp) }
        PickDetail(
            name = "My computer's model",
            detail = "Ollama or LM Studio on the same Wi-Fi.",
            onClick = { onOpen(Inside.Computer) },
        ) { Logo(dev.aster.probe.R.drawable.logo_ollama, 26.dp, tinted = true) }
        PickDetail(
            name = "Use a key",
            detail = "OpenRouter, Gemini, Claude and others.",
            onClick = { onOpen(Inside.Keys) },
        ) { Logo(dev.aster.probe.R.drawable.logo_openrouter, 26.dp, tinted = true) }
    }
}

/** A [Pick] whose line under the name wraps, for a choice that needs a sentence to explain it. */
@Composable
private fun PickDetail(name: String, detail: String, badge: String? = null, onClick: () -> Unit, art: @Composable () -> Unit) {
    Tile(onClick = onClick, minHeight = 76.dp) {
        Box(Modifier.size(width = 40.dp, height = 48.dp), contentAlignment = Alignment.Center) { art() }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(text = name, style = Type.tileName, color = Ink.text)
                badge?.let { Pill(it) }
            }
            Text(text = detail, style = Type.tileSub, color = Ink.dim)
        }
        Chevron()
    }
}

@Composable
private fun Computer(
    servers: List<Lan.Server>?,
    scanning: Boolean,
    onWifi: Boolean,
    onScan: () -> Unit,
    onServer: (Lan.Server, String) -> Unit,
    onLink: (String) -> Unit,
    onType: () -> Unit,
) {
    LaunchedEffect(Unit) { if (servers == null && !scanning) onScan() }
    var picking by remember { mutableStateOf<Lan.Server?>(null) }
    when {
        scanning -> Prose("Looking for Ollama and LM Studio on your Wi-Fi. This takes a few seconds.")
        !onWifi && servers.isNullOrEmpty() -> Prose(
            "This phone is not on Wi-Fi. Connect it to the same Wi-Fi as your computer, then scan again.",
        )
        servers.isNullOrEmpty() -> NothingFound(onLink)
        else -> {
            Prose("Tap the model to use. Pick one that can use tools; bigger models follow instructions better.")
            servers.forEach { server ->
                SectionLabel(server.name, Modifier.padding(top = 20.dp, bottom = 8.dp))
                GroupCard {
                    if (server.models.isEmpty()) {
                        Text(
                            text = "It has no models yet. Download one on the computer, then scan again.",
                            style = Type.secondary,
                            color = Ink.dim,
                            modifier = Modifier.padding(14.dp),
                        )
                    }
                    server.models.take(SHOWN_MODELS).forEachIndexed { i, model ->
                        SettingRow(label = Models.pretty(model), value = "", onClick = { onServer(server, model) })
                        if (i < server.models.size.coerceAtMost(SHOWN_MODELS) - 1) RowDivider()
                    }
                    if (server.models.size > SHOWN_MODELS) {
                        RowDivider()
                        SettingRow(
                            label = "All ${server.models.size} models",
                            value = "",
                            onClick = { picking = server },
                        )
                    }
                }
            }
        }
    }
    if (!scanning) {
        Row(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QuietButton(text = "Scan again", onClick = onScan, modifier = Modifier.weight(1f), color = Ink.accent)
            QuietButton(text = "Type the address", onClick = onType, modifier = Modifier.weight(1f))
        }
    }
    picking?.let { server ->
        PickerSheet(
            label = server.name.uppercase(),
            options = server.models.map { Option(id = it, title = Models.pretty(it), detail = it) },
            chosenId = null,
            onPick = { picking = null; onServer(server, it.id) },
            onDismiss = { picking = null },
        )
    }
}

/** What to change on the computer, because both servers only listen to the computer itself out of the box. */
@Composable
private fun NothingFound(onLink: (String) -> Unit) {
    Prose(
        "Nothing answered. Ollama and LM Studio only listen to their own computer until you let the " +
            "network in. Do this on the computer, then scan again.",
    )
    SectionLabel("Ollama", Modifier.padding(top = 20.dp, bottom = 8.dp))
    CodeBlock(text = "OLLAMA_HOST=0.0.0.0 OLLAMA_CONTEXT_LENGTH=32768 ollama serve", onCopy = null)
    Prose(
        "Or in the Ollama app's settings, turn on Expose Ollama to the network. The longer context matters: " +
            "Droid's instructions alone fill Ollama's default.",
    )
    SectionLabel("LM Studio", Modifier.padding(top = 20.dp, bottom = 8.dp))
    Prose(
        "Open the Developer tab, start the server, and in its settings turn on Serve on Local Network. " +
            "Or run this in a terminal:",
        Modifier.padding(top = 0.dp),
    )
    CodeBlock(text = "lms server start --bind 0.0.0.0", onCopy = null, modifier = Modifier.padding(top = 8.dp))
    QuietButton(
        text = "LM Studio's guide",
        onClick = { onLink("https://lmstudio.ai/docs/developer/core/server/serve-on-network") },
        modifier = Modifier.padding(top = 4.dp),
    )
}

@Composable
private fun Keys(
    providers: List<Models.Provider>,
    keys: Set<String>,
    onOpen: (Inside) -> Unit,
    onSignIn: () -> Unit,
    busy: String?,
    problem: String?,
) {
    var more by remember { mutableStateOf(false) }
    val keyed = providers.filter { it.needsKey && it.keyVars.isNotEmpty() && !it.custom }
    val short = Models.SHORTLIST.mapNotNull { id -> keyed.firstOrNull { it.id == id } }
    Door(
        title = busy ?: "Sign in with OpenRouter",
        detail = "Opens OpenRouter in the browser and brings a key back, with nothing to copy. " +
            "It has free models and paid ones.",
        onClick = onSignIn,
        modifier = Modifier.padding(top = 12.dp),
    )
    if (problem != null) {
        Text(text = problem, style = Type.secondary, color = Ink.red, modifier = Modifier.padding(top = 10.dp))
    }
    SectionLabel("Paste a key", Modifier.padding(top = 24.dp, bottom = 8.dp))
    GroupCard {
        short.forEachIndexed { i, provider ->
            SettingRow(
                label = provider.name,
                value = when {
                    provider.keyVars.any { it in keys } -> "Key saved"
                    provider.id in FREE_TIER -> "Free tier"
                    else -> ""
                },
                onClick = { onOpen(Inside.Key(provider)) },
            )
            if (i < short.lastIndex) RowDivider()
        }
    }
    GroupCard(Modifier.padding(top = 10.dp)) {
        SettingRow(label = "More providers", value = "${keyed.size}", onClick = { more = true })
        RowDivider()
        SettingRow(label = "Any OpenAI-compatible address", value = "", onClick = { onOpen(Inside.Custom("https://")) })
    }
    if (more) {
        PickerSheet(
            label = "PROVIDER",
            options = keyed.map { Option(id = it.id, title = it.name) },
            chosenId = null,
            onPick = { picked ->
                more = false
                keyed.firstOrNull { it.id == picked.id }?.let { onOpen(Inside.Key(it)) }
            },
            onDismiss = { more = false },
        )
    }
}

@Composable
private fun KeyEntry(
    provider: Models.Provider,
    busy: String?,
    problem: String?,
    onKey: (Models.Provider, String, Boolean) -> Unit,
    onLink: (String) -> Unit,
) {
    var key by remember(provider.id) { mutableStateOf("") }
    Prose("Paste your ${provider.name} key. It stays on this phone, in Droid's own files, and is only sent to ${provider.name}.")
    KEY_PAGES[provider.id]?.let { page ->
        QuietButton(text = "Get a key from ${provider.name}", onClick = { onLink(page) }, color = Ink.accent)
    }
    Field(
        value = key,
        onValueChange = { key = it.trim() },
        hint = "Paste the key here",
        secret = true,
        onDone = { if (key.isNotEmpty() && busy == null) onKey(provider, key, true) },
        modifier = Modifier.padding(top = 8.dp),
    )
    if (problem != null) {
        Text(text = problem, style = Type.secondary, color = Ink.red, modifier = Modifier.padding(top = 10.dp))
    }
    Spacer(Modifier.height(16.dp))
    PrimaryButton(
        text = busy ?: "Check and use it",
        enabled = key.isNotEmpty() && busy == null,
        onClick = { onKey(provider, key, true) },
    )
    if (problem != null && busy == null) QuietButton(text = "Use it anyway", onClick = { onKey(provider, key, false) })
}

@Composable
private fun Custom(start: String, busy: String?, problem: String?, onCustom: (String, String, String, Boolean) -> Unit) {
    var url by remember(start) { mutableStateOf(start) }
    var model by remember { mutableStateOf("") }
    var key by remember { mutableStateOf("") }
    val allowed = Lan.allowedUrl(url)
    Prose(
        "Any server that speaks the OpenAI chat API: a router, a company gateway, or a model on your own " +
            "network. The address usually ends in /v1.",
    )
    SectionLabel("Address", Modifier.padding(top = 20.dp, bottom = 8.dp))
    Field(value = url, onValueChange = { url = it.trim() }, hint = "https://example.com/v1", uri = true)
    if (url.length > "https://".length && !allowed) {
        Text(
            text = "Use an https address, or plain http only to a computer on your own network, such as 192.168.1.20.",
            style = Type.secondary,
            color = Ink.amber,
            modifier = Modifier.padding(top = 8.dp),
        )
    }
    SectionLabel("Model", Modifier.padding(top = 20.dp, bottom = 8.dp))
    Field(value = model, onValueChange = { model = it.trim() }, hint = "The model's id, as the server lists it")
    SectionLabel("Key, if it needs one", Modifier.padding(top = 20.dp, bottom = 8.dp))
    Field(value = key, onValueChange = { key = it.trim() }, hint = "Leave empty if it needs none", secret = true)
    if (problem != null) {
        Text(text = problem, style = Type.secondary, color = Ink.red, modifier = Modifier.padding(top = 10.dp))
    }
    Spacer(Modifier.height(16.dp))
    val ready = allowed && model.isNotEmpty() && busy == null
    PrimaryButton(text = busy ?: "Check and use it", enabled = ready, onClick = { onCustom(url, model, key, true) })
    if (problem != null && ready) QuietButton(text = "Use it anyway", onClick = { onCustom(url, model, key, false) })
}

@Composable
private fun Talk(channel: Channel, onOpen: (Inside) -> Unit, onChannel: (Channel, Map<String, String>) -> Unit) {
    Prose("You can change this later in settings.", Modifier.padding(bottom = 18.dp))
    TileStack {
        PickDetail(
            name = "In this app",
            detail = "A chat inside Droid. Nothing to set up.",
            badge = if (channel == Channel.APP) "Now" else null,
            onClick = { onChannel(Channel.APP, emptyMap()) },
        ) { Mascot(Mood.IDLE, 42.dp) }
        PickDetail(
            name = "Telegram",
            detail = "Message it from any device with your own bot.",
            badge = if (channel == Channel.TELEGRAM) "Now" else null,
            onClick = { onOpen(Inside.Telegram) },
        ) { Logo(dev.aster.probe.R.drawable.logo_telegram, 32.dp) }
        PickDetail(
            name = "WhatsApp or iMessage",
            detail = "Text it like a person, through Photon.",
            badge = if (channel == Channel.PHOTON) "Now" else null,
            onClick = { onOpen(Inside.Photon) },
        ) { Logo(dev.aster.probe.R.drawable.logo_whatsapp, 32.dp) }
    }
}

@Composable
private fun Telegram(onChannel: (Channel, Map<String, String>) -> Unit, onLink: (String) -> Unit) {
    var token by remember { mutableStateOf("") }
    var users by remember { mutableStateOf("") }
    val valid = TELEGRAM_TOKEN.matches(token)
    Prose(
        "In Telegram, message @BotFather, send /newbot, and paste the token it gives you here.",
    )
    QuietButton(text = "Open @BotFather", onClick = { onLink("https://t.me/BotFather") }, color = Ink.accent)
    SectionLabel("Bot token", Modifier.padding(top = 12.dp, bottom = 8.dp))
    Field(value = token, onValueChange = { token = it.trim() }, hint = "123456789:AA...", secret = true)
    SectionLabel("Your Telegram ID", Modifier.padding(top = 20.dp, bottom = 8.dp))
    Field(value = users, onValueChange = { users = it.trim() }, hint = "Leave empty if you do not know it")
    Prose(
        "Once Droid starts, message your bot. Until your id is here it answers nobody, except to tell you " +
            "your id. Paste that into Allowed people in settings.",
    )
    Spacer(Modifier.height(16.dp))
    PrimaryButton(
        text = "Use Telegram",
        enabled = valid,
        onClick = { onChannel(Channel.TELEGRAM, mapOf(Env.TELEGRAM_TOKEN to token, Env.REMOTE_USERS to users)) },
    )
}

@Composable
private fun Photon(onChannel: (Channel, Map<String, String>) -> Unit, onLink: (String) -> Unit) {
    var key by remember { mutableStateOf("") }
    var project by remember { mutableStateOf("") }
    var users by remember { mutableStateOf("") }
    Prose(
        "Photon gives the agent its own iMessage or WhatsApp line. Make a free project at photon.codes, " +
            "then paste its project key and project id here.",
    )
    QuietButton(text = "Open photon.codes", onClick = { onLink("https://photon.codes") }, color = Ink.accent)
    SectionLabel("Project key", Modifier.padding(top = 12.dp, bottom = 8.dp))
    Field(value = key, onValueChange = { key = it.trim() }, hint = "pho_sk_...", secret = true)
    SectionLabel("Project ID", Modifier.padding(top = 20.dp, bottom = 8.dp))
    Field(value = project, onValueChange = { project = it.trim() }, hint = "pho_prj_...")
    SectionLabel("Who may text it", Modifier.padding(top = 20.dp, bottom = 8.dp))
    Field(value = users, onValueChange = { users = it.trim() }, hint = "+447700900123, you@example.com")
    Prose("Phone numbers or emails, separated by commas. Anyone else is ignored.")
    Spacer(Modifier.height(16.dp))
    PrimaryButton(
        text = "Use Photon",
        enabled = key.isNotEmpty() && project.isNotEmpty(),
        onClick = {
            onChannel(
                Channel.PHOTON,
                mapOf(Env.PHOTON_KEY to key, Env.PHOTON_PROJECT to project, Env.REMOTE_USERS to users),
            )
        },
    )
}

@Composable
private fun Permissions(
    readiness: Readiness,
    channel: Channel,
    onGrant: (GrantId) -> Unit,
    onAppInfo: () -> Unit,
    onPosting: () -> Unit,
    onBattery: () -> Unit,
    onTalk: () -> Unit,
) {
    var triedListener by remember { mutableStateOf(false) }
    Prose(
        if (readiness.screen) {
            "Droid can use your apps now. The rest is optional, and you can change it in settings."
        } else {
            "This is how it uses your apps. Android calls it Accessibility."
        },
        Modifier.padding(bottom = 16.dp),
    )
    GroupCard {
        Fact(Glyph.eye, "Reads what is on screen", "Only while it works on your task")
        Fact(Glyph.hand, "Taps, types and scrolls", "The same way your thumb would")
        Fact(Glyph.lock, "Keys stay on your phone", "Nothing is sent to us")
    }
    if (!readiness.screen) {
        Row(
            modifier = Modifier
                .padding(top = 16.dp)
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(Ink.accent.copy(alpha = 0.07f))
                .padding(horizontal = 14.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            LineIcon(Glyph.info, tint = Ink.accent)
            Text(
                text = "Switch greyed out? Tap it once, then open App info, the three dots, and Allow restricted settings.",
                style = Type.secondary,
                color = Ink.text,
            )
        }
        return
    }
    SectionHead("Talk to it in")
    GroupCard {
        SettingRow(label = "Chat", value = where(channel), onClick = onTalk)
    }
    SectionHead("Optional")
    GroupCard {
        Need("Notify me", "Its questions and replies, while you are in another app", readiness.posting, onPosting)
        Need("Keep running", "Stops the battery saver pausing it when the screen is off", readiness.battery, onBattery)
        Need("Keyboard", "Lets it type. Its keyboard has no keys, so switch back to yours to type", readiness.keyboard) { onGrant(GrantId.KEYBOARD) }
        Need("Read notifications", "Lets it react to messages and alerts", readiness.listener) {
            triedListener = true
            onGrant(GrantId.NOTIFICATIONS)
        }
    }
    if (triedListener && !readiness.listener && readiness.restricted) {
        RestrictedHelp("Read notifications", onAppInfo, Modifier.padding(top = 10.dp))
    }
}

@Composable
private fun SectionHead(text: String) {
    Text(text = text, style = Type.section, color = Ink.faint, modifier = Modifier.padding(start = 4.dp, top = 22.dp, bottom = 8.dp))
}

/** One thing screen access lets Droid do, said plainly with its icon. */
@Composable
private fun Fact(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, detail: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) { LineIcon(icon) }
        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(text = title, style = Type.rowTitle, color = Ink.text)
            Text(text = detail, style = Type.secondary, color = Ink.dim)
        }
    }
}

@Composable
private fun Need(label: String, detail: String, on: Boolean, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .pressable(onClick)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(text = label, style = Type.rowTitle, color = Ink.text)
            Text(text = detail, style = Type.secondary, color = Ink.dim)
        }
        if (on) Badge("On", Ink.live) else Text(text = "Turn on", style = Type.body, color = Ink.accent)
    }
}

/** The channel as its door on the talk step names it. */
private fun where(channel: Channel): String = when (channel) {
    Channel.APP -> "In this app"
    Channel.TELEGRAM -> "Telegram"
    Channel.PHOTON -> "iMessage or WhatsApp"
    Channel.NONE -> "Only other agents"
}

private const val SHOWN_MODELS = 6
private val TELEGRAM_TOKEN = Regex("[0-9]{5,15}:[A-Za-z0-9_-]{20,80}")
/** Providers with a free tier worth naming in the list. */
private val FREE_TIER = setOf("openrouter", "google_gemini", "nvidia_nim", "mistral")
/** Where each shortlisted provider hands out keys, so nobody has to search for the page. */
private val KEY_PAGES = mapOf(
    "openrouter" to "https://openrouter.ai/keys",
    "google_gemini" to "https://aistudio.google.com/apikey",
    "nvidia_nim" to "https://build.nvidia.com",
    "mistral" to "https://console.mistral.ai/api-keys",
    "deepseek" to "https://platform.deepseek.com/api_keys",
    "anthropic" to "https://console.anthropic.com/settings/keys",
    "openai" to "https://platform.openai.com/api-keys",
    "moonshot" to "https://platform.moonshot.ai",
    "zai" to "https://z.ai/manage-apikey/apikey-list",
)
