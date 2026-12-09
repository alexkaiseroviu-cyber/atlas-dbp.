package com.bespokeperformance.atlasdbp

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.clickable
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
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

private val supportedGames = listOf("Forza Horizon 5", "Forza Horizon 6", "Forza Motorsport (2023)")

@Composable
fun GarageScreen() {
    val context = LocalContext.current
    val feedbackView = LocalView.current
    val vehicles = remember {
        mutableStateListOf<AtlasVehicle>().apply { addAll(GaragePersistence.load(context)) }
    }
    var showAdd by remember { mutableStateOf(false) }

    Column(Modifier.padding(horizontal = 18.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text("YOUR GARAGE", style = androidx.compose.material3.MaterialTheme.typography.labelMedium)
                Text("${vehicles.size} vehicles", style = androidx.compose.material3.MaterialTheme.typography.headlineSmall)
            }
            Button(onClick = { AtlasFeedback.selection(feedbackView, context); showAdd = true }) { Text("Add vehicle") }
        }
        if (vehicles.isEmpty()) {
            Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors()) {
                Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Garage is empty", style = androidx.compose.material3.MaterialTheme.typography.titleMedium)
                    Text("Add a vehicle to start organizing your Forza setups.")
                }
            }
        } else {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(vehicles, key = { it.id }) { vehicle ->
                    Card(Modifier.fillMaxWidth()) {
                        Row(Modifier.padding(16.dp).fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("${vehicle.year} ${vehicle.manufacturer} ${vehicle.model}",
                                    style = androidx.compose.material3.MaterialTheme.typography.titleMedium)
                                Text(vehicle.game, style = androidx.compose.material3.MaterialTheme.typography.bodySmall)
                            }
                            TextButton(onClick = {
                                vehicles.removeAll { it.id == vehicle.id }
                                GaragePersistence.save(context, vehicles)
                                AtlasFeedback.warning(feedbackView, context)
                            }) { Text("Delete") }
                        }
                    }
                }
            }
        }
    }
    if (showAdd) {
        AddVehicleDialog(
            onDismiss = { showAdd = false },
            onSave = { vehicle ->
                vehicles.add(vehicle)
                GaragePersistence.save(context, vehicles)
                AtlasFeedback.success(feedbackView, context)
                showAdd = false
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AddVehicleDialog(onDismiss: () -> Unit, onSave: (AtlasVehicle) -> Unit) {
    var game by remember { mutableStateOf(supportedGames.first()) }
    var expanded by remember { mutableStateOf(false) }
    var year by remember { mutableStateOf("") }
    var manufacturer by remember { mutableStateOf("") }
    var model by remember { mutableStateOf("") }
    val valid = year.isNotBlank() && manufacturer.isNotBlank() && model.isNotBlank()

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add vehicle") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.fillMaxWidth()) {
                    OutlinedTextField(
                        value = game,
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Game") },
                        modifier = Modifier.fillMaxWidth().clickable { expanded = true }
                    )
                    DropdownMenu(
                        expanded = expanded,
                        onDismissRequest = { expanded = false }
                    ) {
                        supportedGames.forEach { item ->
                            DropdownMenuItem(
                                text = { Text(item) },
                                onClick = { game = item; expanded = false }
                            )
                        }
                    }
                }
                OutlinedTextField(year, { year = it }, label = { Text("Year") }, singleLine = true)
                OutlinedTextField(manufacturer, { manufacturer = it }, label = { Text("Manufacturer") }, singleLine = true)
                OutlinedTextField(model, { model = it }, label = { Text("Model") }, singleLine = true)
                Text("Vehicle details are stored on this device. No catalog lookup or tuning calculation is performed.",
                    style = androidx.compose.material3.MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = {
            Button(enabled = valid, onClick = {
                onSave(AtlasVehicle(game = game, year = year.trim(), manufacturer = manufacturer.trim(), model = model.trim()))
            }) { Text("Save") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } }
    )
}
