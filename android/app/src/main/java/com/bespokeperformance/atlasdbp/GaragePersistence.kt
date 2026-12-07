package com.bespokeperformance.atlasdbp

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class AtlasVehicle(
    val id: String = UUID.randomUUID().toString(),
    val game: String,
    val year: String,
    val manufacturer: String,
    val model: String
)

object GaragePersistence {
    private const val PREFS = "atlas_local_garage"
    private const val KEY = "vehicles_v1"

    fun load(context: Context): List<AtlasVehicle> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]") ?: "[]"
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).map { index ->
                val item = array.getJSONObject(index)
                AtlasVehicle(
                    id = item.getString("id"),
                    game = item.getString("game"),
                    year = item.getString("year"),
                    manufacturer = item.getString("manufacturer"),
                    model = item.getString("model")
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun save(context: Context, vehicles: List<AtlasVehicle>) {
        val array = JSONArray()
        vehicles.forEach { vehicle ->
            array.put(JSONObject().apply {
                put("id", vehicle.id)
                put("game", vehicle.game)
                put("year", vehicle.year)
                put("manufacturer", vehicle.manufacturer)
                put("model", vehicle.model)
            })
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(KEY, array.toString()).apply()
    }
}
