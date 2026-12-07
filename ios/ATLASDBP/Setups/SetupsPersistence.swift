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

enum SetupsPersistence {
    private static let key = "atlas.setups.v1"

    static func load() -> [AtlasSetup] {
        guard let data = UserDefaults.standard.data(forKey: key),
              let setups = try? JSONDecoder().decode([AtlasSetup].self, from: data) else { return [] }
        return setups
    }

    static func save(_ setups: [AtlasSetup]) {
        guard let data = try? JSONEncoder().encode(setups) else { return }
        UserDefaults.standard.set(data, forKey: key)
    }
}
