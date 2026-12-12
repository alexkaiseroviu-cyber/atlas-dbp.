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

    AsyncFunction("recommendTune") { args: Map<String, Any?> ->
      try {
        val game = (args["game"] as? Number)?.toInt()
          ?: return@AsyncFunction mapOf("success" to false, "status" to 3, "error" to "Missing game identifier.")
        val discipline = (args["discipline"] as? Number)?.toInt()
          ?: return@AsyncFunction mapOf("success" to false, "status" to 3, "error" to "Missing discipline identifier.")
        if (game !in 0..2) {
          return@AsyncFunction mapOf("success" to false, "status" to 3, "error" to "Unsupported game identifier.")
        }
        if (discipline !in 0..8) {
          return@AsyncFunction mapOf("success" to false, "status" to 3, "error" to "Unsupported discipline identifier.")
        }
        @Suppress("UNCHECKED_CAST")
        val vehicle = (args["vehicle"] as? Map<String, Double>) ?: emptyMap()
        val keys = listOf("mass_kg", "front_weight_fraction", "wheelbase_m", "track_m", "tire_diameter_m", "drivetrain", "adjustable_aero", "power_kw", "torque_nm")
        val vehicleValues = keys.map { key -> vehicle[key] ?: Double.NaN }.toDoubleArray()
        val baselineValues = ((args["baselineValues"] as? List<*>)?.mapNotNull { (it as? Number)?.toDouble() } ?: emptyList()).toDoubleArray()
        val baselineHas = ((args["baselineHasValue"] as? List<*>)?.mapNotNull { (it as? Number)?.toInt() } ?: emptyList()).toIntArray()
        val hasBaseline = if (baselineValues.size == 21 && baselineHas.size == 21) 1 else 0
        val paddedBaseline = if (hasBaseline == 1) baselineValues else DoubleArray(21)
        val paddedHas = if (hasBaseline == 1) baselineHas else IntArray(21)
        parseObject(
          AtlasEngineNative.nativeRecommendTune(
            game,
            discipline,
            vehicleValues,
            if (args["cgHeightM"] is Number) 1 else 0,
            (args["cgHeightM"] as? Number)?.toDouble() ?: 0.0,
            if (args["tireTempFrontC"] is Number && args["tireTempRearC"] is Number) 1 else 0,
            (args["tireTempFrontC"] as? Number)?.toDouble() ?: 0.0,
            (args["tireTempRearC"] as? Number)?.toDouble() ?: 0.0,
            if (args["targetSpeedKph"] is Number) 1 else 0,
            (args["targetSpeedKph"] as? Number)?.toDouble() ?: 0.0,
            if (args["redlineRpm"] is Number) 1 else 0,
            (args["redlineRpm"] as? Number)?.toDouble() ?: 0.0,
            (args["gearCount"] as? Number)?.toInt() ?: 0,
            (args["upgradeCompatibility"] as? Number)?.toInt() ?: 0,
            if ((args["requireVerifiedSliders"] as? Boolean) == true) 1 else 0,
            hasBaseline,
            paddedBaseline,
            paddedHas
          )
        )
      } catch (error: Throwable) {
        mapOf("success" to false, "status" to 3, "error" to "Native recommendation failed: ${error.message ?: "library load or JNI failure"}")
      }
    }

    AsyncFunction("engineeringEval") { op: Int, values: List<Double>, states: List<Int> ->
      try {
        parseObject(AtlasEngineNative.nativeEngineeringEval(op, values.toDoubleArray(), states.toIntArray()))
      } catch (error: Throwable) {
        mapOf("ok" to false, "error" to "Native engineering evaluation failed: ${error.message ?: "library load or JNI failure"}")
      }
    }

    AsyncFunction("analyzeGearing") { game: Int, input: Map<String, Double> ->
      val keys = listOf("gear_count", "drivetrain", "redline_rpm", "tire_diameter_m", "target_speed_kph", "torque_nm")
      val values = keys.map { key -> input[key] ?: Double.NaN }.toDoubleArray()
      try { parseObject(AtlasEngineNative.nativeAnalyzeGearing(game, values)) }
      catch (error: Throwable) { mapOf("success" to false, "error" to "Native gearing analysis failed: ${error.message ?: "library load or JNI failure"}") }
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
