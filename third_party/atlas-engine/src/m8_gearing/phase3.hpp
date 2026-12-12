#pragma once
#include <string>
#include "../m14_tune_composer/phase2.hpp"
namespace atlas::phase3 {
// Input sanity limits (not physical claims): redline_rpm [100, 100000], tire_diameter_m [0.05, 5],
// target_speed_kph [1, 2000], torque_nm (0, 100000], gear_count [2, 8]. `drivetrain` is currently unused.
struct GearingInput { double redline_rpm; double tire_diameter_m; int gear_count; double target_speed_kph; double torque_nm; atlas::phase2::Drivetrain drivetrain; };
struct GearingOutput { double final_drive; double predicted_top_speed_kph; double ratios[8]; int gear_count; };
struct AeroOutput { bool active; double front_downforce_n; double rear_downforce_n; };
// Both solvers are transactional: the output object is modified only when the function returns true.
bool solve_gearing(const GearingInput&, GearingOutput&, std::string& error);
bool solve_aero(const atlas::phase2::VehicleInput&, double target_speed_kph, AeroOutput&, std::string& error);
}
