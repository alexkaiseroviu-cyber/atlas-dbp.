import ExpoModulesCore

public final class AtlasDBPEngineModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AtlasDBPEngine")

    AsyncFunction("getCapabilities") { (game: Int) -> [String: Any] in
      AtlasEngineBridge.capabilities(forGame: game) as? [String: Any] ?? ["available": false, "error": "Invalid native response."]
    }

    AsyncFunction("composeGripStreet") { (game: Int, input: [String: Double], requireVerifiedRanges: Bool) -> [String: Any] in
      let values = input.mapValues { NSNumber(value: $0) }
      return AtlasEngineBridge.composeGripStreet(forGame: game, input: values, requireVerifiedRanges: requireVerifiedRanges) as? [String: Any]
        ?? ["success": false, "error": "Invalid native response."]
    }

    AsyncFunction("recommendTune") { (args: [String: Any]) -> [String: Any] in
      AtlasEngineBridge.recommendTune(args) as? [String: Any] ?? ["success": false, "error": "Invalid native response."]
    }

    AsyncFunction("engineeringEval") { (op: Int, values: [Double], states: [Int]) -> [String: Any] in
      let numbers = values.map { NSNumber(value: $0) }
      let provenance = states.map { NSNumber(value: $0) }
      return AtlasEngineBridge.engineeringEvalOp(op, values: numbers, states: provenance) as? [String: Any]
        ?? ["ok": false, "error": "Invalid native response."]
    }

    AsyncFunction("analyzeGearing") { (game: Int, input: [String: Double]) -> [String: Any] in
      let values = input.mapValues { NSNumber(value: $0) }
      return AtlasEngineBridge.analyzeGearing(forGame: game, input: values) as? [String: Any]
        ?? ["success": false, "error": "Invalid native response."]
    }
  }
}
