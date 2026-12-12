#include "disciplines.hpp"

namespace atlas::tuning {

const char* discipline_name(Discipline d) {
  switch (d) {
    case Discipline::Road: return "road";
    case Discipline::Circuit: return "circuit";
    case Discipline::Street: return "street";
    case Discipline::Drag: return "drag";
    case Discipline::Drift: return "drift";
    case Discipline::OffRoad: return "off_road";
    case Discipline::CrossCountry: return "cross_country";
    case Discipline::Rally: return "rally";
    case Discipline::Speed: return "speed";
    default: return nullptr;
  }
}

bool discipline_from_int(int value, Discipline& out) {
  if (value < 0 || value >= static_cast<int>(Discipline::Count)) return false;
  out = static_cast<Discipline>(value);
  return true;
}

DisciplineProfile discipline_profile(Discipline d) {
  // Profiles encode relative objectives only. They do not invent game settings.
  switch (d) {
    case Discipline::Drag:
      return DisciplineProfile{0.7, 1.0, 0.3, 0.2, 0.5, 0.4, 0.2, 0.6, 0.8, 1.0, 0.2, 0.3, 0.1, 1.0};
    case Discipline::Circuit:
      return DisciplineProfile{0.9, 0.8, 1.0, 1.0, 1.0, 1.0, 0.9, 1.0, 0.8, 0.4, 1.0, 0.4, 0.5, 0.7};
    case Discipline::Road:
      return DisciplineProfile{0.8, 0.7, 0.9, 0.9, 0.9, 0.9, 0.7, 0.9, 0.7, 0.4, 0.9, 0.5, 0.4, 0.8};
    case Discipline::Street:
      return DisciplineProfile{0.7, 0.6, 0.7, 0.7, 0.7, 0.7, 0.4, 0.7, 0.6, 0.5, 0.7, 0.6, 0.4, 0.7};
    case Discipline::Drift:
      return DisciplineProfile{0.6, 0.5, 0.8, 0.7, 0.6, 0.6, 0.2, 0.5, 1.0, 0.5, 0.4, 0.4, 1.0, 0.3};
    case Discipline::OffRoad:
      return DisciplineProfile{0.8, 0.5, 0.4, 0.5, 0.9, 0.9, 0.1, 0.5, 0.7, 0.7, 0.5, 1.0, 0.3, 0.7};
    case Discipline::CrossCountry:
      return DisciplineProfile{0.8, 0.6, 0.5, 0.5, 0.9, 0.9, 0.2, 0.5, 0.7, 0.7, 0.5, 1.0, 0.3, 0.8};
    case Discipline::Rally:
      return DisciplineProfile{0.8, 0.6, 0.6, 0.6, 0.9, 0.9, 0.2, 0.6, 0.8, 0.7, 0.6, 1.0, 0.5, 0.7};
    case Discipline::Speed:
      return DisciplineProfile{0.6, 1.0, 0.5, 0.4, 0.6, 0.5, 0.9, 0.5, 0.5, 0.3, 0.3, 0.3, 0.2, 1.0};
    default:
      return DisciplineProfile{};
  }
}

}  // namespace atlas::tuning
