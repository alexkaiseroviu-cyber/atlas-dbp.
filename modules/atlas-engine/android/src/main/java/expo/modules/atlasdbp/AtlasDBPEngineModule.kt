package expo.modules.atlasdbp

import com.bespokeperformance.atlasdbp.engine.AtlasEngineNative
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject

class AtlasDBPEngineModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AtlasDBPEngine")

    AsyncFunction("getCapabilities") { game: Int ->
      try { parseObject(AtlasEngineNative.nativeCapabilities(game)) }
      catch (error: Throwable) { mapOf("available" to false, "error" to "Native engine unavailable: ${error.message ?: "library load or JNI failure"}") }
    }

    AsyncFunction("composeGripStreet") { game: Int, input: Map<String, Double>, requireVerifiedRanges: Boolean ->
      val keys = listOf("mass_kg", "front_weight_fraction", "wheelbase_m", "track_m", "tire_diameter_m", "drivetrain", "adjustable_aero", "power_kw", "torque_nm")
      val values = keys.map { key -> input[key] ?: Double.NaN }.toDoubleArray()
      val flags = if (requireVerifiedRanges) 1 else 0
      try { parseObject(AtlasEngineNative.nativeComposeGripStreet(game, values, flags)) }
      catch (error: Throwable) { mapOf("success" to false, "error" to "Native engine call failed: ${error.message ?: "library load or JNI failure"}") }
    }
  }

  private fun parseObject(raw: String): Map<String, Any?> {
    return try {
      jsonObjectToMap(JSONObject(raw))
    } catch (error: Exception) {
      mapOf("available" to false, "success" to false, "error" to "Invalid native engine response: ${error.message ?: "parse failure"}")
    }
  }

  private fun jsonObjectToMap(json: JSONObject): Map<String, Any?> {
    val result = mutableMapOf<String, Any?>()
    val keys = json.keys()
    while (keys.hasNext()) {
      val key = keys.next()
      result[key] = jsonValue(json.opt(key))
    }
    return result
  }

  private fun jsonValue(value: Any?): Any? = when (value) {
    is JSONObject -> jsonObjectToMap(value)
    is JSONArray -> (0 until value.length()).map { jsonValue(value.opt(it)) }
    JSONObject.NULL -> null
    else -> value
  }
}
