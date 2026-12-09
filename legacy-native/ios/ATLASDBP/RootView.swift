import SwiftUI

private enum AtlasTab: String, CaseIterable, Identifiable {
    case garage = "Garage", tune = "Tune", compare = "Compare"
    case setups = "Setups", lapAnalysis = "Lap Analysis", settings = "Settings"
    var id: String { rawValue }
    var symbol: String {
        switch self {
        case .garage: return "car.side"
        case .tune: return "slider.horizontal.3"
        case .compare: return "arrow.left.arrow.right"
        case .setups: return "square.stack.3d.up"
        case .lapAnalysis: return "stopwatch"
        case .settings: return "gearshape"
        }
    }
    var detail: String {
        switch self {
        case .garage: return "Your local vehicle workspace"
        case .tune: return "Setup editing workspace"
        case .compare: return "Compare saved setup records"
        case .setups: return "Manage and restore your setups"
        case .lapAnalysis: return "Review recorded lap sessions"
        case .settings: return "Application preferences and local data"
        }
    }
}

struct RootView: View {
    @State private var selected: AtlasTab = .garage
    @AppStorage(AtlasPreferences.appearanceKey) private var appearance = AtlasAppearance.system.rawValue
    var body: some View {
        TabView(selection: $selected) {
            ForEach(AtlasTab.allCases) { tab in
                NavigationStack {
                    FeatureLandingView(tab: tab)
                        .navigationTitle(tab.rawValue)
                        .navigationBarTitleDisplayMode(.large)
                }
                .tabItem { Label(tab.rawValue, systemImage: tab.symbol) }
                .tag(tab)
            }
        }
        .tint(.primary)
        .onChange(of: selected) { _, _ in AtlasFeedback.selection() }
        .preferredColorScheme(AtlasAppearance(rawValue: appearance)?.colorScheme)
    }
}

private struct FeatureLandingView: View {
    let tab: AtlasTab
    var body: some View {
        if tab == .garage {
            GarageView()
        } else if tab == .setups {
            SetupsView()
        } else if tab == .compare {
            CompareWorkspaceView()
        } else if tab == .settings {
            SettingsView()
        } else {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("ATLAS-D.B.P")
                            .font(.system(.caption, design: .monospaced, weight: .semibold))
                            .tracking(2.2).foregroundStyle(.secondary)
                        Text(tab.detail).font(.title2.weight(.semibold))
                    }
                    if tab == .tune || tab == .lapAnalysis {
                        StatusCard(heading: "ENGINE NOT CONNECTED", title: "Engine integration pending",
                            message: "This workspace is not connected to the verified C++ engine. No tuning calculations, validation, or lap-performance conclusions are being performed.",
                            status: AtlasPalette.warning)
                    } else {
                        StatusCard(heading: "FOUNDATION", title: "Native workspace initialized",
                            message: "The " + tab.rawValue.lowercased() + " feature surface is established. Its data workflows will be implemented in subsequent development steps.",
                            status: .secondary)
                    }
                }.padding(20)
            }
            .background(Color(uiColor: .systemGroupedBackground))
        }
    }
}

private struct CompareWorkspaceView: View {
    @State private var setups = SetupsPersistence.load()
    @State private var vehicles = GaragePersistence.load()
    @State private var baselineID: UUID?
    @State private var comparisonID: UUID?

    private var baseline: AtlasSetup? { setups.first { $0.id == baselineID } }
    private var comparison: AtlasSetup? { setups.first { $0.id == comparisonID } }
    private func vehicle(for setup: AtlasSetup?) -> AtlasVehicle? {
        guard let setup else { return nil }
        return vehicles.first { $0.id == setup.vehicleID }
    }
    private func vehicleName(_ vehicle: AtlasVehicle?) -> String {
        guard let vehicle else { return "Vehicle unavailable" }
        return "\(vehicle.year) \(vehicle.manufacturer) \(vehicle.model)"
    }

    var body: some View {
        Group {
            if setups.count < 2 {
                ContentUnavailableView("Two setups required", systemImage: "arrow.left.arrow.right",
                    description: Text("Create at least two saved setups in Setups to compare them here."))
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        VStack(alignment: .leading, spacing: 5) {
                            Text("SETUP COMPARISON").font(.caption.weight(.bold)).tracking(1.3).foregroundStyle(.secondary)
                            Text("Compare saved records").font(.title2.weight(.semibold))
                        }
                        Picker("Baseline", selection: $baselineID) {
                            ForEach(setups) { setup in Text(setup.name).tag(Optional(setup.id)) }
                        }
                        .pickerStyle(.menu)
                        .onChange(of: baselineID) { _, value in
                            AtlasFeedback.selection()
                            if value == comparisonID { comparisonID = setups.first(where: { $0.id != value })?.id }
                        }
                        Picker("Comparison", selection: $comparisonID) {
                            ForEach(setups.filter { $0.id != baselineID }) { setup in
                                Text(setup.name).tag(Optional(setup.id))
                            }
                        }
                        .pickerStyle(.menu)
                        .onChange(of: comparisonID) { _, _ in AtlasFeedback.selection() }

                        if let baseline, let comparison {
                            let leftVehicle = vehicle(for: baseline)
                            let rightVehicle = vehicle(for: comparison)
                            VStack(alignment: .leading, spacing: 14) {
                                Text(baseline.vehicleID == comparison.vehicleID ? "SAME VEHICLE" : "DIFFERENT VEHICLES")
                                    .font(.caption.weight(.bold)).foregroundStyle(.secondary)
                                CompareFieldRow(label: "Vehicle", left: vehicleName(leftVehicle), right: vehicleName(rightVehicle))
                                CompareFieldRow(label: "Game", left: leftVehicle?.game ?? "Unavailable", right: rightVehicle?.game ?? "Unavailable")
                                CompareFieldRow(label: "Setup name", left: baseline.name, right: comparison.name)
                                CompareFieldRow(label: "Notes", left: baseline.notes.isEmpty ? "—" : baseline.notes,
                                                right: comparison.notes.isEmpty ? "—" : comparison.notes)
                                CompareFieldRow(label: "Last updated",
                                    left: baseline.updatedAt.formatted(date: .abbreviated, time: .shortened),
                                    right: comparison.updatedAt.formatted(date: .abbreviated, time: .shortened))
                                CompareFieldRow(label: "Saved revisions",
                                    left: String(SetupsPersistence.revisions(for: baseline.id).count),
                                    right: String(SetupsPersistence.revisions(for: comparison.id).count))
                            }
                            .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 18))
                        }
                        Text("Only saved setup metadata is compared. Tuning parameter values and performance outcomes are unavailable until the verified engine and recorded lap data are integrated.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }.padding(20)
                }
                .background(Color(uiColor: .systemGroupedBackground))
            }
        }
        .onAppear {
            setups = SetupsPersistence.load()
            vehicles = GaragePersistence.load()
            if baselineID == nil { baselineID = setups.first?.id }
            if comparisonID == nil || comparisonID == baselineID {
                comparisonID = setups.first(where: { $0.id != baselineID })?.id
            }
        }
    }
}

private struct CompareFieldRow: View {
    let label: String
    let left: String
    let right: String
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(label.uppercased()).font(.caption2.weight(.bold)).tracking(0.7).foregroundStyle(.secondary)
            HStack(alignment: .top, spacing: 12) {
                Text(left).frame(maxWidth: .infinity, alignment: .leading)
                Text(right).frame(maxWidth: .infinity, alignment: .leading)
            }.font(.subheadline)
        }
    }
}

private struct StatusCard: View {
    let heading: String
    let title: String
    let message: String
    let status: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(heading).font(.caption.weight(.bold)).tracking(1).foregroundStyle(status)
            Text(title).font(.headline)
            Text(message).font(.subheadline).foregroundStyle(.secondary)
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(uiColor: .secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 18))
    }
}

#Preview { RootView() }
