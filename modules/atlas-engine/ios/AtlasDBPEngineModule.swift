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

    AsyncFunction("analyzeGearing") { (game: Int, input: [String: Double]) -> [String: Any] in
      let values = input.mapValues { NSNumber(value: $0) }
      return AtlasEngineBridge.analyzeGearing(forGame: game, input: values) as? [String: Any]
        ?? ["success": false, "error": "Invalid native response."]
    }
  }
}
