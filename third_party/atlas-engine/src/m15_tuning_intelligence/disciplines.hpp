#pragma once
#include <cstddef>

namespace atlas::tuning {

enum class Discipline : int {
  Road = 0,
  Circuit = 1,
  Street = 2,
  Drag = 3,
  Drift = 4,
  OffRoad = 5,
  CrossCountry = 6,
  Rally = 7,
  Speed = 8,
  Count = 9
};

// Relative domain weights in [0, 1]. Higher means the discipline prioritizes that domain more.
struct DisciplineProfile {
  double tire_pressure;
  double gearing;
  double alignment;
  double arb;
  double springs;
  double damping;
  double aero;
  double braking;
  double differential;
  double launch_traction;
  double cornering_balance;
  double compliance;
  double rear_rotation;
  double straight_stability;
};

const char* discipline_name(Discipline d);
bool discipline_from_int(int value, Discipline& out);
DisciplineProfile discipline_profile(Discipline d);

}  // namespace atlas::tuning
