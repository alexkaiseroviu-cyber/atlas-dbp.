#pragma once
#include <string>
#include <vector>
namespace atlas::phase2 {
enum class Drivetrain { FWD, RWD, AWD };

// Input sanity limits. These are NOT physical claims about any game's cars; they exist so that
// every intermediate value of the solvers stays finite and well conditioned.
//   mass_kg [1, 100000]  front_weight_fraction [0.05, 0.95]  wheelbase_m [0.1, 20]
//   track_m [0.1, 10]    tire_diameter_m [0.05, 5]           power_kw, torque_nm [0, 100000]
struct VehicleInput { double mass_kg; double front_weight_fraction; double wheelbase_m; double track_m; double tire_diameter_m; Drivetrain drivetrain; bool adjustable_aero; double power_kw; double torque_nm; };
struct Fh5Ranges { double spring_min, spring_max, ride_min, ride_max, damper_min, damper_max, arb_min, arb_max, camber_min, camber_max, toe_min, toe_max, caster_min, caster_max, pressure_min, pressure_max, diff_min, diff_max, brake_balance_min, brake_balance_max, brake_pressure_min, brake_pressure_max; };
struct Tune { double spring_front, spring_rear, ride_front, ride_rear, bump_front, bump_rear, rebound_front, rebound_rear, arb_front, arb_rear, camber_front, camber_rear, toe_front, toe_rear, caster, pressure_front, pressure_rear, diff_accel, diff_decel, brake_balance, brake_pressure; std::vector<std::string> notes; };

// Evidence status of the built-in range tables. Every table is currently an unconfirmed fixture.
inline constexpr const char* kRangeEvidenceStatus = "unconfirmed_fixture_only";

Fh5Ranges fh5_grip_street_ranges();
// Rejects non-finite or out-of-limit vehicle data (see limits above) and invalid drivetrain values.
bool validate_vehicle(const VehicleInput&, std::string& error);
// Rejects non-finite ranges and ranges whose minimum exceeds their maximum.
bool validate_ranges(const Fh5Ranges&, std::string& error);
// Transactional: `Tune` is modified only when the function returns true.
bool compose_grip_street(const VehicleInput&, const Fh5Ranges&, Tune&, std::string& error);
bool validate(const Tune&, const Fh5Ranges&, std::string& error);
}
