#pragma once
// Modular tuning-domain analyzers. Physical SI analysis is always preferred.
// Game-slider mapping is never invented: when verified ranges are absent the domain returns
// evidence-insufficient / physical-only states.
#include <string>
#include <vector>
#include "../m2_vehicle_model/dynamics.hpp"
#include "../m8_gearing/phase3.hpp"
#include "disciplines.hpp"

namespace atlas::tuning {

enum class EvidenceKind : int {
  Missing = 0,
  UnconfirmedFixture = 1,
  Verified = 2,
  UserEntered = 3,
  Unverified = 4,
  Unsupported = 5
};

enum class Confidence : int {
  None = 0,
  Low = 1,
  Medium = 2,
  High = 3
};

enum class Availability : int {
  Available = 0,
  PhysicalOnly = 1,
  EvidenceInsufficient = 2,
  Unsupported = 3,
  InvalidInput = 4,
  NotApplicable = 5
};

enum class ParameterId : int {
  PressureFront = 0,
  PressureRear = 1,
  SpringFront = 2,
  SpringRear = 3,
  RideFront = 4,
  RideRear = 5,
  BumpFront = 6,
  BumpRear = 7,
  ReboundFront = 8,
  ReboundRear = 9,
  ArbFront = 10,
  ArbRear = 11,
  CamberFront = 12,
  CamberRear = 13,
  ToeFront = 14,
  ToeRear = 15,
  Caster = 16,
  DiffAccel = 17,
  DiffDecel = 18,
  DiffCenter = 19,
  BrakeBalance = 20,
  BrakePressure = 21,
  FinalDrive = 22,
  AeroFront = 23,
  AeroRear = 24,
  Count = 25
};

const char* parameter_id_name(ParameterId id);
const char* evidence_kind_name(EvidenceKind e);
const char* confidence_name(Confidence c);
const char* availability_name(Availability a);

struct DomainFinding {
  ParameterId id;
  bool has_current;
  double current;
  bool has_proposed;
  double proposed;
  EvidenceKind evidence;
  Confidence confidence;
  Availability availability;
  std::string unit;            // SI or "physical_ratio" / "deg" etc.
  std::string explanation;
  std::string expected_effect;
  std::string warning;
};

struct SetupValues {
  // Same 21 fields as atlas_phase2_tune, plus optional center diff / aero / final drive.
  double values[21];
  int has_value[21];
  int gear_count;
  double gear_ratios[8];
  double final_drive;
  int has_gearing;
  double aero_front_n;
  double aero_rear_n;
  int has_aero;
  double diff_center;
  int has_diff_center;
};

struct DomainContext {
  atlas::m2::ChassisState chassis;
  Discipline discipline;
  DisciplineProfile profile;
  bool ranges_verified;
  bool has_baseline;
  SetupValues baseline;
  bool has_tire_temps;
  double tire_temp_front_c;
  double tire_temp_rear_c;
  double target_speed_kph;
  bool has_target_speed;
  double redline_rpm;
  bool has_redline;
  int requested_gear_count;
};

// Individual domain analyzers — each is independently testable.
bool analyze_tire_pressure(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);
bool analyze_gearing(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);
bool analyze_alignment(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);
bool analyze_arb(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);
bool analyze_springs_ride(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);
bool analyze_damping(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);
bool analyze_aero(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);
bool analyze_braking(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);
bool analyze_differential(const DomainContext& ctx, std::vector<DomainFinding>& out, std::string& error);

// Extended gearing kinematics (physical) — does not invent game slider values.
struct GearingAnalysis {
  int gear_count;
  double final_drive;
  double ratios[8];
  double overall[8];
  double speed_at_redline_kph[8];
  double rpm_at_target_speed[8];
  double spacing_ratio[7];  // ratio[i]/ratio[i+1]
  double predicted_top_speed_kph;
  double mean_spacing;
  double spacing_spread;
  bool traction_warning;
  bool power_band_warning;
  std::string notes;
};
bool analyze_gearing_kinematics(const atlas::phase3::GearingInput& in, const atlas::phase3::GearingOutput* solved_or_null,
                                GearingAnalysis& out, std::string& error);

}  // namespace atlas::tuning
