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

data class AtlasSetupRevision(
    val id: String = UUID.randomUUID().toString(),
    val setupId: String,
    val name: String,
    val notes: String,
    val capturedAt: Long = System.currentTimeMillis()
)

object SetupsPersistence {
    private const val PREFS = "atlas_local_setups"
    private const val KEY = "setups_v1"
    private const val REVISION_KEY = "setup_revisions_v1"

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

    fun revisions(context: Context, setupId: String): List<AtlasSetupRevision> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(REVISION_KEY, "[]") ?: "[]"
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { index ->
                val item = array.getJSONObject(index)
                if (item.getString("setupId") != setupId) return@mapNotNull null
                AtlasSetupRevision(
                    id = item.getString("id"),
                    setupId = item.getString("setupId"),
                    name = item.getString("name"),
                    notes = item.optString("notes", ""),
                    capturedAt = item.optLong("capturedAt")
                )
            }.sortedByDescending { it.capturedAt }
        } catch (_: Exception) { emptyList() }
    }

    fun recordRevision(context: Context, setup: AtlasSetup) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val array = try { JSONArray(prefs.getString(REVISION_KEY, "[]") ?: "[]") } catch (_: Exception) { JSONArray() }
        array.put(JSONObject().apply {
            put("id", UUID.randomUUID().toString())
            put("setupId", setup.id)
            put("name", setup.name)
            put("notes", setup.notes)
            put("capturedAt", System.currentTimeMillis())
        })
        prefs.edit().putString(REVISION_KEY, array.toString()).apply()
    }
}
