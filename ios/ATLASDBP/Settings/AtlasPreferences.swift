import SwiftUI

enum AtlasAppearance: String, CaseIterable, Identifiable {
    case system, light, dark
    var id: String { rawValue }
    var label: String { rawValue.capitalized }
    var colorScheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }
}

enum AtlasPreferences {
    static let appearanceKey = "atlas.preferences.appearance"
    static let unitsKey = "atlas.preferences.units"
    static let precisionKey = "atlas.preferences.precision"
    static let hapticsKey = "atlas.preferences.haptics"
}
