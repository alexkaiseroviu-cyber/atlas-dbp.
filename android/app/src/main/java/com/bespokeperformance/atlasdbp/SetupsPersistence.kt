package com.bespokeperformance.atlasdbp

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class AtlasSetup(
    val id: String = UUID.randomUUID().toString(),
    val vehicleId: String,
    val name: String,
    val notes: String = "",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
)

object SetupsPersistence {
    private const val PREFS = "atlas_local_setups"
    private const val KEY = "setups_v1"

    fun load(context: Context): List<AtlasSetup> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]") ?: "[]"
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).map { index ->
                val item = array.getJSONObject(index)
                AtlasSetup(
                    id = item.getString("id"),
                    vehicleId = item.getString("vehicleId"),
                    name = item.getString("name"),
                    notes = item.optString("notes", ""),
                    createdAt = item.optLong("createdAt"),
                    updatedAt = item.optLong("updatedAt")
                )
            }
        } catch (_: Exception) { emptyList() }
    }

    fun save(context: Context, setups: List<AtlasSetup>) {
        val array = JSONArray()
        setups.forEach { setup ->
            array.put(JSONObject().apply {
                put("id", setup.id)
                put("vehicleId", setup.vehicleId)
                put("name", setup.name)
                put("notes", setup.notes)
                put("createdAt", setup.createdAt)
                put("updatedAt", setup.updatedAt)
            })
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(KEY, array.toString()).apply()
    }
}
