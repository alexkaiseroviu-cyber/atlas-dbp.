import SwiftUI
import UIKit
import AudioToolbox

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
    static let systemSFXKey = "atlas.preferences.systemSFX"
}

enum AtlasFeedback {
    static func success() {
        haptic(.success)
        sound()
    }

    static func selection() {
        haptic(.selection)
    }

    static func warning() {
        haptic(.warning)
        sound()
    }

    static func destructive() {
        haptic(.warning)
        sound()
    }

    private static func haptic(_ kind: UINotificationFeedbackGenerator.FeedbackType) {
        guard UserDefaults.standard.object(forKey: AtlasPreferences.hapticsKey) as? Bool ?? true else { return }
        UINotificationFeedbackGenerator().notificationOccurred(kind)
    }

    private static func haptic(_ kind: UIImpactFeedbackGenerator.FeedbackStyle) {
        guard UserDefaults.standard.object(forKey: AtlasPreferences.hapticsKey) as? Bool ?? true else { return }
        UIImpactFeedbackGenerator(style: kind).impactOccurred()
    }

    private static func haptic(_ kind: SelectionFeedback) {
        guard UserDefaults.standard.object(forKey: AtlasPreferences.hapticsKey) as? Bool ?? true else { return }
        UISelectionFeedbackGenerator().selectionChanged()
    }

    private enum SelectionFeedback { case selection }

    private static func sound() {
        guard UserDefaults.standard.object(forKey: AtlasPreferences.systemSFXKey) as? Bool ?? true else { return }
        AudioServicesPlayAlertSound(kSystemSoundID_UserPreferredAlert)
    }
}
