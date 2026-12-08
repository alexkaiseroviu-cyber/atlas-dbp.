package com.bespokeperformance.atlasdbp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Card
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

private data class Destination(val label: String, val description: String)
private val destinations = listOf(
    Destination("Garage", "Your local vehicle workspace"),
    Destination("Tune", "Setup editing workspace"),
    Destination("Compare", "Compare saved setup records"),
    Destination("Setups", "Manage and restore your setups"),
    Destination("Lap Analysis", "Review recorded lap sessions"),
    Destination("Settings", "Application preferences and local data")
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { AtlasApp() }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AtlasApp() {
    val context = LocalContext.current
    val feedbackView = androidx.compose.ui.platform.LocalView.current
    var selected by remember { mutableIntStateOf(0) }
    var theme by remember { mutableStateOf(context.getSharedPreferences("atlas_preferences", android.content.Context.MODE_PRIVATE).getString("theme", "System") ?: "System") }
    val destination = destinations[selected]
    val dark = theme == "Dark" || (theme == "System" && isSystemInDarkTheme())
    MaterialTheme(colorScheme = if (dark) darkColorScheme() else lightColorScheme()) {
        Scaffold(
            topBar = { TopAppBar(title = { Text(destination.label) }) },
            bottomBar = {
                NavigationBar {
                    destinations.forEachIndexed { index, item ->
                        NavigationBarItem(
                            selected = selected == index,
                            onClick = {
                                if (selected != index) AtlasFeedback.selection(feedbackView, context)
                                selected = index
                            },
                            icon = { Text(item.label.take(1)) },
                            label = { Text(item.label, maxLines = 1) }
                        )
                    }
                }
            }
        ) { insets ->
            Surface(Modifier.fillMaxSize().padding(insets), color = MaterialTheme.colorScheme.surface) {
                when (selected) {
                    0 -> GarageScreen()
                    2 -> CompareScreen()
                    3 -> SetupsScreen()
                    5 -> SettingsScreen(theme = theme, onThemeChange = { theme = it })
                    else -> {
                        Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("ATLAS-D.B.P", style = MaterialTheme.typography.labelMedium)
                                Text(destination.description, style = MaterialTheme.typography.headlineSmall)
                            }
                            val isEngineFeature = selected == 1 || selected == 4
                            StatusPanel(
                                heading = if (isEngineFeature) "ENGINE NOT CONNECTED" else "FOUNDATION",
                                title = if (isEngineFeature) "Engine integration pending" else "Native workspace initialized",
                                body = if (isEngineFeature)
                                    "This workspace is not connected to the verified C++ engine. No tuning calculations, validation, or lap-performance conclusions are being performed."
                                else
                                    "The " + destination.label.lowercase() + " feature surface is established. Its data workflows will be implemented in subsequent development steps."
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatusPanel(heading: String, title: String, body: String) {
    Surface(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large, tonalElevation = 2.dp) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(heading, style = MaterialTheme.typography.labelMedium)
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(body, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun CompareScreen() {
    val context = LocalContext.current
    val vehicles = remember { GaragePersistence.load(context) }
    val setups = remember { SetupsPersistence.load(context) }
    var baselineId by remember { mutableStateOf(setups.getOrNull(0)?.id) }
    var comparisonId by remember { mutableStateOf(setups.getOrNull(1)?.id) }
    val baseline = setups.firstOrNull { it.id == baselineId }
    val comparison = setups.firstOrNull { it.id == comparisonId }
    val leftVehicle = baseline?.let { item -> vehicles.firstOrNull { it.id == item.vehicleId } }
    val rightVehicle = comparison?.let { item -> vehicles.firstOrNull { it.id == item.vehicleId } }

    Column(Modifier.fillMaxSize().padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("SETUP COMPARISON", style = MaterialTheme.typography.labelMedium)
        Text("Compare saved records", style = MaterialTheme.typography.headlineSmall)
        if (setups.size < 2) {
            Text("Create at least two saved setups in Setups to compare them here.")
        } else {
            SetupChoiceField("Baseline", setups, baselineId) { selected ->
                baselineId = selected
                if (selected == comparisonId) comparisonId = setups.firstOrNull { it.id != selected }?.id
            }
            SetupChoiceField("Comparison", setups.filter { it.id != baselineId }, comparisonId) { comparisonId = it }
            if (baseline != null && comparison != null) {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(if (baseline.vehicleId == comparison.vehicleId) "SAME VEHICLE" else "DIFFERENT VEHICLES",
                            style = MaterialTheme.typography.labelMedium)
                        CompareValueRow("Vehicle", vehicleLabel(leftVehicle), vehicleLabel(rightVehicle))
                        CompareValueRow("Game", leftVehicle?.game ?: "Unavailable", rightVehicle?.game ?: "Unavailable")
                        CompareValueRow("Setup name", baseline.name, comparison.name)
                        CompareValueRow("Notes", baseline.notes.ifBlank { "—" }, comparison.notes.ifBlank { "—" })
                        CompareValueRow("Last updated", formatTime(baseline.updatedAt), formatTime(comparison.updatedAt))
                        CompareValueRow("Saved revisions",
                            SetupsPersistence.revisions(context, baseline.id).size.toString(),
                            SetupsPersistence.revisions(context, comparison.id).size.toString())
                    }
                }
                Text("Only saved setup metadata is compared. Tuning parameter values and performance outcomes are unavailable until the verified engine and recorded lap data are integrated.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun SetupChoiceField(label: String, setups: List<AtlasSetup>, selectedId: String?, onSelect: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    val selected = setups.firstOrNull { it.id == selectedId }
    Box(Modifier.fillMaxWidth()) {
        OutlinedTextField(
            value = selected?.name ?: "Choose a setup",
            onValueChange = {},
            readOnly = true,
            label = { Text(label) },
            modifier = Modifier.fillMaxWidth().clickable { expanded = true }
        )
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            setups.forEach { setup ->
                DropdownMenuItem(text = { Text(setup.name) }, onClick = { onSelect(setup.id); expanded = false })
            }
        }
    }
}

@Composable
private fun CompareValueRow(label: String, left: String, right: String) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(left, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            Text(right, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        }
    }
}

private fun vehicleLabel(vehicle: AtlasVehicle?): String =
    vehicle?.let { "${it.year} ${it.manufacturer} ${it.model}" } ?: "Vehicle unavailable"

private fun formatTime(timestamp: Long): String =
    java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.MEDIUM, java.text.DateFormat.SHORT)
        .format(java.util.Date(timestamp))
