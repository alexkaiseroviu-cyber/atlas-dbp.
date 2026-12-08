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
        case .compare: return "Compare saved setup revisions"
        case .setups: return "Manage and restore your setups"
        case .lapAnalysis: return "Review recorded lap sessions"
        case .settings: return "Application preferences and local data"
        }
    }
}

struct RootView: View {
    @State private var selected: AtlasTab = .garage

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
    }
}

private struct FeatureLandingView: View {
    let tab: AtlasTab
    var body: some View {
        if tab == .garage {
            GarageView()
        } else if tab == .setups {
            SetupsView()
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
                    StatusCard(
                        heading: "ENGINE NOT CONNECTED",
                        title: "Engine integration pending",
                        message: "This workspace is not connected to the verified C++ engine. No tuning calculations, validation, or lap-performance conclusions are being performed.",
                        status: AtlasPalette.warning
                    )
                } else {
                    StatusCard(
                        heading: "FOUNDATION",
                        title: "Native workspace initialized",
                        message: "The " + tab.rawValue.lowercased() + " feature surface is established. Its data workflows will be implemented in subsequent development steps.",
                        status: .secondary
                    )
                }
            }.padding(20)
        }
        .background(Color(uiColor: .systemGroupedBackground))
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
        .background(Color(uiColor: .secondarySystemGroupedBackground),
                    in: RoundedRectangle(cornerRadius: 18))
    }
}

#Preview { RootView() }
