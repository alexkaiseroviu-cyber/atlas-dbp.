package com.bespokeperformance.atlasdbp

import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp

private object AtlasSettings {
    private const val PREFS = "atlas_preferences"
    fun get(context: Context, key: String, fallback: String) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(key, fallback) ?: fallback
    fun put(context: Context, key: String, value: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(key, value).apply()
    }
    fun haptics(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("haptics", true)
    fun haptics(context: Context, value: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("haptics", value).apply()
    }
    fun systemSfx(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("system_sfx", true)
    fun systemSfx(context: Context, value: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("system_sfx", value).apply()
    }
}

@Composable
fun SettingsScreen(theme: String, onThemeChange: (String) -> Unit) {
    val context = LocalContext.current
    val feedbackView = LocalView.current
    var units by remember { mutableStateOf(AtlasSettings.get(context, "units", "Metric")) }
    var precision by remember { mutableStateOf(AtlasSettings.get(context, "precision", "2")) }
    var haptics by remember { mutableStateOf(AtlasSettings.haptics(context)) }
    var systemSfx by remember { mutableStateOf(AtlasSettings.systemSfx(context)) }

    Column(Modifier.fillMaxSize().padding(18.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text("PREFERENCES", style = MaterialTheme.typography.labelMedium)
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Appearance", style = MaterialTheme.typography.titleMedium)
                listOf("System", "Light", "Dark").forEach { option ->
                    Row {
                        RadioButton(selected = theme == option, onClick = {
                            AtlasFeedback.selection(feedbackView, context)
                            onThemeChange(option); AtlasSettings.put(context, "theme", option)
                        })
                        Text(option, modifier = Modifier.padding(top = 12.dp))
                    }
                }
            }
        }
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Measurement", style = MaterialTheme.typography.titleMedium)
                Text("Units")
                listOf("Metric", "Imperial").forEach { option ->
                    Row {
                        RadioButton(selected = units == option, onClick = {
                            AtlasFeedback.selection(feedbackView, context)
                            units = option; AtlasSettings.put(context, "units", option)
                        })
                        Text(option, modifier = Modifier.padding(top = 12.dp))
                    }
                }
                Text("Numeric precision")
                listOf("1", "2", "3", "4").forEach { option ->
                    Row {
                        RadioButton(selected = precision == option, onClick = {
                            AtlasFeedback.selection(feedbackView, context)
                            precision = option; AtlasSettings.put(context, "precision", option)
                        })
                        Text("$option decimals", modifier = Modifier.padding(top = 12.dp))
                    }
                }
                Text("These preferences affect presentation only; stored values retain full precision.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Card(Modifier.fillMaxWidth()) {
            Column {
                Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(Modifier.weight(1f)) {
                        Text("Haptic feedback", style = MaterialTheme.typography.titleMedium)
                        Text("Native feedback for supported actions", style = MaterialTheme.typography.bodySmall)
                    }
                    Switch(checked = haptics, onCheckedChange = {
                        AtlasFeedback.selection(feedbackView, context)
                        haptics = it; AtlasSettings.haptics(context, it)
                    })
                }
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(Modifier.weight(1f)) {
                        Text("SYSTEM SFX", style = MaterialTheme.typography.titleMedium)
                        Text("System notification tones for confirmations and warnings",
                            style = MaterialTheme.typography.bodySmall)
                    }
                    Switch(checked = systemSfx, onCheckedChange = {
                        AtlasFeedback.selection(feedbackView, context)
                        systemSfx = it; AtlasSettings.systemSfx(context, it)
                    })
                }
            }
        }
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Local data", style = MaterialTheme.typography.titleMedium)
                Text("Your data remains on this device. No accounts, cloud sync, analytics, or network services are used.")
                Text("Device-local backup and restore are the next settings milestone.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        Text("ATLAS-D.B.P  •  Engine not connected", style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
