package dev.aster.probe.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp

/**
 * The row is the control for the thing it reports: tapping it lands on the
 * settings screen that turns it on, so the state and the fix are one target.
 */
@Composable
fun GrantRow(grant: Grant, onOpen: (Grant) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .pressable { onOpen(grant) }
            .padding(horizontal = 16.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(text = grant.label, style = MaterialTheme.typography.bodyMedium, color = Ink.text)
        Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (grant.on) {
                Text(
                    text = "On",
                    style = Type.label,
                    color = Ink.live,
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(Ink.live.copy(alpha = 0.13f))
                        .padding(horizontal = 9.dp, vertical = 4.dp),
                )
            } else {
                Text(text = "Turn on", style = MaterialTheme.typography.labelMedium, color = Ink.accent)
                Chevron()
            }
        }
    }
}
