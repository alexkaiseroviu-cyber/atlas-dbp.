import Foundation

struct AtlasSetup: Identifiable, Codable, Equatable {
    var id: UUID
    var vehicleID: UUID
    var name: String
    var notes: String
    var createdAt: Date
    var updatedAt: Date

    init(id: UUID = UUID(), vehicleID: UUID, name: String, notes: String = "", createdAt: Date = .now, updatedAt: Date = .now) {
        self.id = id
        self.vehicleID = vehicleID
        self.name = name
        self.notes = notes
        self.createdAt = createdAt
        self.updatedAt = updatedAt
    }
}

struct AtlasSetupRevision: Identifiable, Codable, Equatable {
    var id: UUID
    var setupID: UUID
    var name: String
    var notes: String
    var capturedAt: Date

    init(setup: AtlasSetup, capturedAt: Date = .now) {
        id = UUID()
        setupID = setup.id
        name = setup.name
        notes = setup.notes
        self.capturedAt = capturedAt
    }
}

enum SetupsPersistence {
    private static let key = "atlas.setups.v1"
    private static let revisionsKey = "atlas.setup-revisions.v1"

    static func load() -> [AtlasSetup] {
        guard let data = UserDefaults.standard.data(forKey: key),
              let setups = try? JSONDecoder().decode([AtlasSetup].self, from: data) else { return [] }
        return setups
    }

    static func save(_ setups: [AtlasSetup]) {
        guard let data = try? JSONEncoder().encode(setups) else { return }
        UserDefaults.standard.set(data, forKey: key)
    }

    static func revisions(for setupID: UUID) -> [AtlasSetupRevision] {
        loadRevisions().filter { $0.setupID == setupID }.sorted { $0.capturedAt > $1.capturedAt }
    }

    static func recordRevision(of setup: AtlasSetup) {
        var revisions = loadRevisions()
        revisions.append(AtlasSetupRevision(setup: setup))
        guard let data = try? JSONEncoder().encode(revisions) else { return }
        UserDefaults.standard.set(data, forKey: revisionsKey)
    }

    private static func loadRevisions() -> [AtlasSetupRevision] {
        guard let data = UserDefaults.standard.data(forKey: revisionsKey),
              let revisions = try? JSONDecoder().decode([AtlasSetupRevision].self, from: data) else { return [] }
        return revisions
    }
}
