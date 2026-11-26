package dev.aster.probe.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp

private val BubbleShape = RoundedCornerShape(18.dp)
private val Mine = Brush.verticalGradient(listOf(Color(0xFF2A8BFF), Color(0xFF0A6CF0)))

/** What was said: yours on the right in blue, Droid's on the left in grey, as in any chat app. */
@Composable
fun MessageBubble(text: AnnotatedString, agent: Boolean) {
    val widest = (LocalConfiguration.current.screenWidthDp * 0.8f).dp
    Box(Modifier.fillMaxWidth(), contentAlignment = if (agent) Alignment.CenterStart else Alignment.CenterEnd) {
        Text(
            text = text,
            style = Type.prose,
            color = if (agent) Ink.text else Color.White,
            modifier = Modifier
                .widthIn(max = widest)
                .clip(BubbleShape)
                .then(if (agent) Modifier.background(Ink.bubble) else Modifier.background(Mine))
                .padding(start = 13.dp, end = 13.dp, top = 8.dp, bottom = 9.dp),
        )
    }
}
