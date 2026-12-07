import SwiftUI

struct GarageView: View {
    @State private var vehicles = GaragePersistence.load()
    @State private var showingAddVehicle = false

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("YOUR GARAGE")
                        .font(.caption.weight(.bold))
                        .tracking(1.5)
                        .foregroundStyle(.secondary)
                    Text("\(vehicles.count) vehicles")
                        .font(.title2.weight(.semibold))
                }
                Spacer()
                Button {
                    showingAddVehicle = true
                } label: {
                    Label("Add vehicle", systemImage: "plus")
                        .font(.subheadline.weight(.semibold))
                }
                .buttonStyle(.borderedProminent)
                .tint(.primary)
            }
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 16)

            if vehicles.isEmpty {
                ContentUnavailableView(
                    "Your garage is empty",
                    systemImage: "car.side",
                    description: Text("Add a vehicle to start organizing your Forza setups.")
                )
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                List {
                    ForEach(vehicles) { vehicle in
                        VStack(alignment: .leading, spacing: 6) {
                            Text("\(vehicle.year) \(vehicle.manufacturer) \(vehicle.model)")
                                .font(.headline)
                            Text(vehicle.game)
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.secondary)
                        }
                        .padding(.vertical, 5)
                        .swipeActions {
                            Button(role: .destructive) {
                                remove(vehicle)
                            } label: {
                                Label("Delete", systemImage: "trash")
                            }
                        }
                    }
                }
                .listStyle(.insetGrouped)
            }
        }
        .sheet(isPresented: $showingAddVehicle) {
            AddVehicleView { vehicle in
                vehicles.append(vehicle)
                GaragePersistence.save(vehicles)
            }
        }
    }

    private func remove(_ vehicle: AtlasVehicle) {
        vehicles.removeAll { $0.id == vehicle.id }
        GaragePersistence.save(vehicles)
    }
}

private struct AddVehicleView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var game = "Forza Horizon 5"
    @State private var year = ""
    @State private var manufacturer = ""
    @State private var model = ""
    let onSave: (AtlasVehicle) -> Void

    private let games = ["Forza Horizon 5", "Forza Horizon 6", "Forza Motorsport (2023)"]

    var body: some View {
        NavigationStack {
            Form {
                Section("Vehicle") {
                    Picker("Game", selection: $game) {
                        ForEach(games, id: \.self) { Text($0) }
                    }
                    TextField("Year", text: $year)
                        .keyboardType(.numberPad)
                    TextField("Manufacturer", text: $manufacturer)
                        .textInputAutocapitalization(.words)
                    TextField("Model", text: $model)
                        .textInputAutocapitalization(.words)
                }
                Section {
                    Text("Vehicle details are stored on this device. No catalog lookup or tuning calculation is performed.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Add vehicle")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        onSave(AtlasVehicle(game: game, year: year.trimmingCharacters(in: .whitespacesAndNewlines),
                                            manufacturer: manufacturer.trimmingCharacters(in: .whitespacesAndNewlines),
                                            model: model.trimmingCharacters(in: .whitespacesAndNewlines)))
                        dismiss()
                    }
                    .disabled(year.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
                              manufacturer.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
                              model.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }
}
