package com.bespokeperformance.atlasdbp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import java.text.DateFormat
import java.util.Date

@Composable
fun SetupsScreen() {
    val context = LocalContext.current
    val feedbackView = LocalView.current
    val vehicles = remember { GaragePersistence.load(context) }
    val setups = remember { mutableStateListOf<AtlasSetup>().apply { addAll(SetupsPersistence.load(context)) } }
    var showCreate by remember { mutableStateOf(false) }
    var renameTarget by remember { mutableStateOf<AtlasSetup?>(null) }
    var historyTarget by remember { mutableStateOf<AtlasSetup?>(null) }
    var renameText by remember { mutableStateOf("") }
    var historyRefresh by remember { mutableStateOf(0) }

    Column(Modifier.fillMaxSize().padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text("SAVED SETUPS", style = androidx.compose.material3.MaterialTheme.typography.labelMedium)
                Text("${setups.size} setups", style = androidx.compose.material3.MaterialTheme.typography.headlineSmall)
            }
            Button(onClick = { AtlasFeedback.selection(feedbackView, context); showCreate = true }, enabled = vehicles.isNotEmpty()) { Text("New setup") }
        }
        when {
            vehicles.isEmpty() -> Text("Add a vehicle in Garage before creating setups.")
            setups.isEmpty() -> Text("No saved setups yet. Create one to organize a vehicle configuration.")
            else -> LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(setups, key = { it.id }) { setup ->
                    val vehicle = vehicles.firstOrNull { it.id == setup.vehicleId }
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                            Text(setup.name, style = androidx.compose.material3.MaterialTheme.typography.titleMedium)
                            Text(vehicle?.let { "${it.year} ${it.manufacturer} ${it.model}" } ?: "Vehicle unavailable")
                            if (setup.notes.isNotBlank()) Text(setup.notes, style = androidx.compose.material3.MaterialTheme.typography.bodySmall)
                            Text("Updated " + DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(setup.updatedAt)),
                                style = androidx.compose.material3.MaterialTheme.typography.labelSmall)
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                TextButton(onClick = {
                                    AtlasFeedback.selection(feedbackView, context)
                                    renameTarget = setup
                                    renameText = setup.name
                                }) { Text("Rename") }
                                TextButton(onClick = {
                                    AtlasFeedback.selection(feedbackView, context)
                                    historyTarget = setup
                                    historyRefresh++
                                }) { Text("History") }
                                TextButton(onClick = {
                                    val copy = setup.copy(id = java.util.UUID.randomUUID().toString(),
                                        name = setup.name + " Copy", createdAt = System.currentTimeMillis(),
                                        updatedAt = System.currentTimeMillis())
                                    setups.add(copy)
                                    SetupsPersistence.recordRevision(context, copy)
                                    SetupsPersistence.save(context, setups)
                                    AtlasFeedback.success(feedbackView, context)
                                }) { Text("Duplicate") }
                                TextButton(onClick = {
                                    setups.removeAll { it.id == setup.id }
                                    SetupsPersistence.save(context, setups)
                                    AtlasFeedback.warning(feedbackView, context)
                                }) { Text("Delete") }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreate) {
        CreateSetupDialog(vehicles = vehicles, onDismiss = { showCreate = false }) { setup ->
            setups.add(setup)
            SetupsPersistence.recordRevision(context, setup)
            SetupsPersistence.save(context, setups)
            AtlasFeedback.success(feedbackView, context)
            showCreate = false
        }
    }
    renameTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { renameTarget = null },
            title = { Text("Rename setup") },
            text = { OutlinedTextField(value = renameText, onValueChange = { renameText = it }, label = { Text("Setup name") }, singleLine = true) },
            confirmButton = {
                Button(enabled = renameText.isNotBlank(), onClick = {
                    val index = setups.indexOfFirst { it.id == target.id }
                    if (index >= 0) {
                        SetupsPersistence.recordRevision(context, setups[index])
                        setups[index] = setups[index].copy(name = renameText.trim(), updatedAt = System.currentTimeMillis())
                        SetupsPersistence.recordRevision(context, setups[index])
                        SetupsPersistence.save(context, setups)
                        AtlasFeedback.success(feedbackView, context)
                    }
                    renameTarget = null
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { renameTarget = null }) { Text("Cancel") } }
        )
    }
    historyTarget?.let { target ->
        val revisions = remember(target.id, historyRefresh) { SetupsPersistence.revisions(context, target.id) }
        AlertDialog(
            onDismissRequest = { historyTarget = null },
            title = { Text("Revision history") },
            text = {
                if (revisions.isEmpty()) {
                    Text("No revisions recorded yet. A revision is captured when this setup is created or changed.")
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        revisions.forEach { revision ->
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(revision.name, style = androidx.compose.material3.MaterialTheme.typography.titleSmall)
                                if (revision.notes.isNotBlank()) Text(revision.notes, style = androidx.compose.material3.MaterialTheme.typography.bodySmall)
                                Text(DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date(revision.capturedAt)),
                                    style = androidx.compose.material3.MaterialTheme.typography.labelSmall)
                                TextButton(onClick = {
                                    val index = setups.indexOfFirst { it.id == target.id }
                                    if (index >= 0) {
                                        SetupsPersistence.recordRevision(context, setups[index])
                                        setups[index] = setups[index].copy(
                                            name = revision.name, notes = revision.notes,
                                            updatedAt = System.currentTimeMillis()
                                        )
                                        SetupsPersistence.recordRevision(context, setups[index])
                                        SetupsPersistence.save(context, setups)
                                        AtlasFeedback.success(feedbackView, context)
                                    }
                                    historyTarget = null
                                }) { Text("Restore this revision") }
                            }
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { historyTarget = null }) { Text("Done") } }
        )
    }
}

@Composable
private fun CreateSetupDialog(vehicles: List<AtlasVehicle>, onDismiss: () -> Unit, onSave: (AtlasSetup) -> Unit) {
    var selectedVehicle by remember { mutableStateOf(vehicles.firstOrNull()?.id.orEmpty()) }
    var expanded by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var notes by remember { mutableStateOf("") }
    val selectedLabel = vehicles.firstOrNull { it.id == selectedVehicle }?.let {
        "${it.year} ${it.manufacturer} ${it.model}"
    }.orEmpty()

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("New setup") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.fillMaxWidth()) {
                    OutlinedTextField(value = selectedLabel, onValueChange = {}, readOnly = true,
                        label = { Text("Vehicle") }, modifier = Modifier.fillMaxWidth().clickable { expanded = true })
                    DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                        vehicles.forEach { vehicle ->
                            DropdownMenuItem(text = { Text("${vehicle.year} ${vehicle.manufacturer} ${vehicle.model}") },
                                onClick = { selectedVehicle = vehicle.id; expanded = false })
                        }
                    }
                }
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Setup name") }, singleLine = true)
                OutlinedTextField(value = notes, onValueChange = { notes = it }, label = { Text("Notes (optional)") })
                Text("Local setup record only. No tuning values are calculated or validated until the verified engine is integrated.",
                    style = androidx.compose.material3.MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = {
            Button(enabled = name.isNotBlank() && selectedVehicle.isNotBlank(), onClick = {
                onSave(AtlasSetup(vehicleId = selectedVehicle, name = name.trim(), notes = notes.trim()))
            }) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}
