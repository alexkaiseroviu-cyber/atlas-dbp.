import SwiftUI

struct SetupsView: View {
    @State private var vehicles = GaragePersistence.load()
    @State private var setups = SetupsPersistence.load()
    @State private var showingCreate = false
    @State private var showingRename = false
    @State private var renameID: UUID?
    @State private var renameText = ""
    @State private var historySetup: AtlasSetup?

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text("SAVED SETUPS").font(.caption.weight(.bold)).tracking(1.4).foregroundStyle(.secondary)
                    Text("\(setups.count) setups").font(.title2.weight(.semibold))
                }
                Spacer()
                Button { AtlasFeedback.selection(); showingCreate = true } label: {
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
                            Button("Revision history", systemImage: "clock.arrow.circlepath") {
                                historySetup = setup
                            }
                        }
                        .swipeActions {
                            Button { duplicate(setup) } label: {
                                Label("Duplicate", systemImage: "plus.square.on.square")
                            }.tint(.secondary)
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
                SetupsPersistence.recordRevision(of: setup)
                SetupsPersistence.save(setups)
                AtlasFeedback.success()
            }
        }
        .sheet(item: $historySetup) { setup in
            SetupHistoryView(setup: setup, revisions: SetupsPersistence.revisions(for: setup.id)) { revision in
                guard let index = setups.firstIndex(where: { $0.id == setup.id }) else { return }
                SetupsPersistence.recordRevision(of: setups[index])
                setups[index].name = revision.name
                setups[index].notes = revision.notes
                setups[index].updatedAt = .now
                SetupsPersistence.recordRevision(of: setups[index])
                SetupsPersistence.save(setups)
                AtlasFeedback.success()
                historySetup = nil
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
                SetupsPersistence.recordRevision(of: setups[index])
                setups[index].name = cleaned
                setups[index].updatedAt = .now
                SetupsPersistence.recordRevision(of: setups[index])
                SetupsPersistence.save(setups)
                AtlasFeedback.success()
                renameID = nil
            }
        } message: {
            Text("Rename this local setup record.")
        }
    }

    private func duplicate(_ setup: AtlasSetup) {
        let copy = AtlasSetup(vehicleID: setup.vehicleID, name: setup.name + " Copy", notes: setup.notes)
        setups.append(copy)
        SetupsPersistence.recordRevision(of: copy)
        SetupsPersistence.save(setups)
        AtlasFeedback.success()
    }

    private func remove(_ setup: AtlasSetup) {
        setups.removeAll { $0.id == setup.id }
        SetupsPersistence.save(setups)
        AtlasFeedback.destructive()
    }
}

private struct SetupHistoryView: View {
    @Environment(\.dismiss) private var dismiss
    let setup: AtlasSetup
    let revisions: [AtlasSetupRevision]
    let onRestore: (AtlasSetupRevision) -> Void

    var body: some View {
        NavigationStack {
            Group {
                if revisions.isEmpty {
                    ContentUnavailableView("No revision history", systemImage: "clock",
                        description: Text("A revision is captured when this setup is created or changed."))
                } else {
                    List(revisions) { revision in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(revision.name).font(.headline)
                            if !revision.notes.isEmpty {
                                Text(revision.notes).font(.subheadline).foregroundStyle(.secondary)
                            }
                            Text(revision.capturedAt.formatted(date: .abbreviated, time: .shortened))
                                .font(.caption.monospaced()).foregroundStyle(.tertiary)
                            Button("Restore this revision", systemImage: "arrow.uturn.backward") {
                                onRestore(revision)
                            }
                            .buttonStyle(.bordered)
                        }.padding(.vertical, 5)
                    }
                }
            }
            .navigationTitle("Revision history")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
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
