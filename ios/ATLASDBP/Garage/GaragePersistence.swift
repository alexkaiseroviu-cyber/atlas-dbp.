import Foundation

struct AtlasVehicle: Identifiable, Codable, Equatable {
    var id: UUID
    var game: String
    var year: String
    var manufacturer: String
    var model: String

    init(id: UUID = UUID(), game: String, year: String, manufacturer: String, model: String) {
        self.id = id
        self.game = game
        self.year = year
        self.manufacturer = manufacturer
        self.model = model
    }
}

enum GaragePersistence {
    private static let key = "atlas.garage.vehicles.v1"

    static func load() -> [AtlasVehicle] {
        guard let data = UserDefaults.standard.data(forKey: key),
              let vehicles = try? JSONDecoder().decode([AtlasVehicle].self, from: data) else {
            return []
        }
        return vehicles
    }

    static func save(_ vehicles: [AtlasVehicle]) {
        guard let data = try? JSONEncoder().encode(vehicles) else { return }
        UserDefaults.standard.set(data, forKey: key)
    }
}
