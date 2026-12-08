import SwiftUI
import UIKit
import AVFoundation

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
    private static var player: AVAudioPlayer?

    static func success() {
        notification(.success)
        sound(warning: false)
    }

    static func selection() {
        guard UserDefaults.standard.object(forKey: AtlasPreferences.hapticsKey) as? Bool ?? true else { return }
        UISelectionFeedbackGenerator().selectionChanged()
    }

    static func warning() {
        notification(.warning)
        sound(warning: true)
    }

    static func destructive() {
        notification(.warning)
        sound(warning: true)
    }

    private static func notification(_ type: UINotificationFeedbackGenerator.FeedbackType) {
        guard UserDefaults.standard.object(forKey: AtlasPreferences.hapticsKey) as? Bool ?? true else { return }
        UINotificationFeedbackGenerator().notificationOccurred(type)
    }

    // Original, locally synthesized UI tones. The ambient audio session respects
    // the iPhone silent switch and mixes with other audio.
    private static func sound(warning: Bool) {
        guard UserDefaults.standard.object(forKey: AtlasPreferences.systemSFXKey) as? Bool ?? true else { return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        let frequencies: [Double] = warning ? [440, 330] : [660, 880]
        guard let audio = try? AVAudioPlayer(data: makeWave(frequencies: frequencies)) else { return }
        audio.volume = 0.14
        audio.prepareToPlay()
        player = audio
        player?.play()
    }

    private static func makeWave(frequencies: [Double]) -> Data {
        let sampleRate = 44_100
        let samplesPerTone = sampleRate * 55 / 1_000
        var pcm = Data()
        for frequency in frequencies {
            for index in 0..<samplesPerTone {
                let fade = min(1.0, min(Double(index) / 180.0, Double(samplesPerTone - index) / 180.0))
                let phase = 2.0 * Double.pi * frequency * Double(index) / Double(sampleRate)
                let sample = Int16(sin(phase) * fade * 4_200)
                appendLittleEndian(sample, to: &pcm)
            }
        }

        var wave = Data()
        wave.append(contentsOf: Array("RIFF".utf8))
        appendLittleEndian(UInt32(36 + pcm.count), to: &wave)
        wave.append(contentsOf: Array("WAVEfmt ".utf8))
        appendLittleEndian(UInt32(16), to: &wave)
        appendLittleEndian(UInt16(1), to: &wave)
        appendLittleEndian(UInt16(1), to: &wave)
        appendLittleEndian(UInt32(sampleRate), to: &wave)
        appendLittleEndian(UInt32(sampleRate * 2), to: &wave)
        appendLittleEndian(UInt16(2), to: &wave)
        appendLittleEndian(UInt16(16), to: &wave)
        wave.append(contentsOf: Array("data".utf8))
        appendLittleEndian(UInt32(pcm.count), to: &wave)
        wave.append(pcm)
        return wave
    }

    private static func appendLittleEndian<T: FixedWidthInteger>(_ value: T, to data: inout Data) {
        var littleEndian = value.littleEndian
        withUnsafeBytes(of: &littleEndian) { data.append(contentsOf: $0) }
    }
}
