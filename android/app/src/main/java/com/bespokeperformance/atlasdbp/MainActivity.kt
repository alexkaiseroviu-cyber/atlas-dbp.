package com.bespokeperformance.atlasdbp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

private data class Destination(val label: String, val description: String)
private val destinations = listOf(
    Destination("Garage", "Your local vehicle workspace"),
    Destination("Tune", "Setup editing workspace"),
    Destination("Compare", "Compare saved setup revisions"),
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
    var selected by remember { mutableIntStateOf(0) }
    val destination = destinations[selected]
    MaterialTheme {
        Scaffold(
            topBar = { TopAppBar(title = { Text(destination.label) }) },
            bottomBar = {
                NavigationBar {
                    destinations.forEachIndexed { index, item ->
                        NavigationBarItem(
                            selected = selected == index,
                            onClick = { selected = index },
                            icon = { Text(item.label.take(1)) },
                            label = { Text(item.label, maxLines = 1) }
                        )
                    }
                }
            }
        ) { insets ->
            Surface(Modifier.fillMaxSize().padding(insets), color = MaterialTheme.colorScheme.surface) {
                if (selected == 0) {
                    GarageScreen()
                } else if (selected == 3) {
                    SetupsScreen()
                } else {
                    Column(
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(20.dp)
                    ) {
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
