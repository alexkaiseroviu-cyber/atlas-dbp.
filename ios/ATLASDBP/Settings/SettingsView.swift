import SwiftUI

struct SettingsView: View {
    @AppStorage(AtlasPreferences.appearanceKey) private var appearance = AtlasAppearance.system.rawValue
    @AppStorage(AtlasPreferences.unitsKey) private var units = "Metric"
    @AppStorage(AtlasPreferences.precisionKey) private var precision = 2
    @AppStorage(AtlasPreferences.hapticsKey) private var haptics = true
    @AppStorage(AtlasPreferences.systemSFXKey) private var systemSFX = true

    var body: some View {
        Form {
            Section("Appearance") {
                Picker("Theme", selection: $appearance) {
                    ForEach(AtlasAppearance.allCases) { item in Text(item.label).tag(item.rawValue) }
                }
                Text("System follows the device appearance. Light and Dark apply within ATLAS-D.B.P.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Section("Measurement") {
                Picker("Units", selection: $units) {
                    Text("Metric").tag("Metric")
                    Text("Imperial").tag("Imperial")
                }
                Picker("Numeric precision", selection: $precision) {
                    Text("1 decimal").tag(1)
                    Text("2 decimals").tag(2)
                    Text("3 decimals").tag(3)
                    Text("4 decimals").tag(4)
                }
                Text("These settings affect presentation only. Stored values retain their original precision.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Section("Interaction") {
                Toggle("Haptic feedback", isOn: $haptics)
                Toggle("SYSTEM SFX", isOn: $systemSFX)
                Text("Native confirmation and warning feedback for meaningful actions. Audio follows the device's alert and silent-mode behavior.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Section("Local data") {
                Label("Data stays on this device", systemImage: "iphone")
                Text("No accounts, cloud sync, analytics, or network services are used.")
                    .font(.footnote).foregroundStyle(.secondary)
                Text("Device-local backup and restore are the next settings milestone.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            Section("ATLAS-D.B.P") {
                LabeledContent("Application version",
                    value: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1.0")
                LabeledContent("Engine", value: "Not connected")
            }
        }
        .navigationTitle("Settings")
    }
}
