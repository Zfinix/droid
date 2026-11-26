package dev.aster.probe.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/**
 * A setting that is either on or off, with what it does under its name. The
 * whole row is the target, as with [GrantRow], so the words and the switch
 * are one press.
 */
@Composable
fun ToggleRow(label: String, detail: String?, on: Boolean, onChange: (Boolean) -> Unit, enabled: Boolean = true) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .pressable { if (enabled) onChange(!on) }
            .defaultMinSize(minHeight = 52.dp)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(text = label, style = MaterialTheme.typography.bodyMedium, color = if (enabled) Ink.text else Ink.faint)
            if (detail != null) {
                Text(
                    text = detail,
                    style = Type.secondary,
                    color = Ink.dim,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
        }
        Toggle(on)
    }
}
