package dev.aster.probe.ui

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
fun Chevron() {
    Icon(Glyph.chevron, contentDescription = null, tint = Ink.faint, modifier = Modifier.size(16.dp))
}
