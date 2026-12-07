import SwiftUI

struct SetupsView: View {
    @State private var vehicles = GaragePersistence.load()
    @State private var setups = SetupsPersistence.load()
    @State private var showingCreate = false
    @State private var showingRename = false
    @State private var renameID: UUID?
    @State private var renameText = ""

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text("SAVED SETUPS").font(.caption.weight(.bold)).tracking(1.4).foregroundStyle(.secondary)
                    Text("\(setups.count) setups").font(.title2.weight(.semibold))
                }
                Spacer()
                Button { showingCreate = true } label: {
                    Label("New setup", systemImage: "plus").font(.subheadline.weight(.semibold))
                }
                .buttonStyle(.borderedProminent).tint(.primary)
                .disabled(vehicles.isEmpty)
            }
            .padding(.horizontal, 20).padding(.top, 12).padding(.bottom, 12)

            if vehicles.isEmpty {
                ContentUnavailableView("Add a vehicle first", systemImage: "car.side",
                    description: Text("Setups are always attached to a vehicle in your local Garage."))
            } else if setups.isEmpty {
                ContentUnavailableView("No saved setups", systemImage: "square.stack.3d.up",
                    description: Text("Create a setup to organize a vehicle configuration."))
            } else {
                List {
                    ForEach(setups) { setup in
                        let vehicle = vehicles.first { $0.id == setup.vehicleID }
                        VStack(alignment: .leading, spacing: 5) {
                            Text(setup.name).font(.headline)
                            Text(vehicle.map { "\($0.year) \($0.manufacturer) \($0.model)" } ?? "Vehicle unavailable")
                                .font(.subheadline).foregroundStyle(.secondary)
                            if !setup.notes.isEmpty {
                                Text(setup.notes).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                            }
                            Text("Updated \(setup.updatedAt.formatted(date: .abbreviated, time: .shortened))")
                                .font(.caption2.monospaced()).foregroundStyle(.tertiary)
                        }
                        .padding(.vertical, 5)
                        .contextMenu {
                            Button("Rename", systemImage: "pencil") {
                                renameID = setup.id
                                renameText = setup.name
                                showingRename = true
                            }
                        }
                        .swipeActions {
                            Button {
                                duplicate(setup)
                            } label: { Label("Duplicate", systemImage: "plus.square.on.square") }
                            .tint(.secondary)
                            Button(role: .destructive) { remove(setup) } label: {
                                Label("Delete", systemImage: "trash")
                            }
                        }
                    }
                }
                .listStyle(.insetGrouped)
            }
        }
        .onAppear { vehicles = GaragePersistence.load(); setups = SetupsPersistence.load() }
        .sheet(isPresented: $showingCreate) {
            CreateSetupView(vehicles: vehicles) { setup in
                setups.append(setup)
                SetupsPersistence.save(setups)
            }
        }
        .alert("Rename setup", isPresented: $showingRename) {
            TextField("Setup name", text: $renameText)
            Button("Cancel", role: .cancel) { renameID = nil }
            Button("Save") {
                guard let id = renameID,
                      let index = setups.firstIndex(where: { $0.id == id }) else { return }
                let cleaned = renameText.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !cleaned.isEmpty else { return }
                setups[index].name = cleaned
                setups[index].updatedAt = .now
                SetupsPersistence.save(setups)
                renameID = nil
            }
        } message: {
            Text("Rename this local setup record.")
        }
    }

    private func duplicate(_ setup: AtlasSetup) {
        var copy = AtlasSetup(vehicleID: setup.vehicleID, name: setup.name + " Copy", notes: setup.notes)
        copy.updatedAt = .now
        setups.append(copy)
        SetupsPersistence.save(setups)
    }

    private func remove(_ setup: AtlasSetup) {
        setups.removeAll { $0.id == setup.id }
        SetupsPersistence.save(setups)
    }
}

private struct CreateSetupView: View {
    @Environment(\.dismiss) private var dismiss
    let vehicles: [AtlasVehicle]
    let onSave: (AtlasSetup) -> Void
    @State private var vehicleID: UUID?
    @State private var name = ""
    @State private var notes = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Setup") {
                    Picker("Vehicle", selection: $vehicleID) {
                        ForEach(vehicles) { vehicle in
                            Text("\(vehicle.year) \(vehicle.manufacturer) \(vehicle.model)")
                                .tag(Optional(vehicle.id))
                        }
                    }
                    TextField("Setup name", text: $name)
                    TextField("Notes (optional)", text: $notes, axis: .vertical).lineLimit(3...5)
                }
                Section {
                    Text("This creates a local setup record only. No tuning values are calculated or validated until the verified engine is integrated.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("New setup").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        guard let vehicleID else { return }
                        onSave(AtlasSetup(vehicleID: vehicleID, name: name.trimmingCharacters(in: .whitespacesAndNewlines),
                                          notes: notes.trimmingCharacters(in: .whitespacesAndNewlines)))
                        dismiss()
                    }
                    .disabled(vehicleID == nil || name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
            .onAppear { if vehicleID == nil { vehicleID = vehicles.first?.id } }
        }
    }
}
