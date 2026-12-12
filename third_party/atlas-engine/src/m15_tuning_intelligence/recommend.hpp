#pragma once
#include <string>
#include <vector>
#include "domains.hpp"

namespace atlas::tuning {

enum class RecommendStatus : int {
  Success = 0,
  Partial = 1,
  Unavailable = 2,
  Error = 3
};

struct RecommendRequest {
  int game;  // ATLAS_GAME_*
  Discipline discipline;
  atlas::phase2::VehicleInput vehicle;
  bool has_cg_height;
  double cg_height_m;
  bool has_tire_temps;
  double tire_temp_front_c;
  double tire_temp_rear_c;
  bool has_baseline;
  SetupValues baseline;
  bool has_target_speed;
  double target_speed_kph;
  bool has_redline;
  double redline_rpm;
  int gear_count;  // 0 = default 6
  bool require_verified_game_sliders;
  // Upgrade compatibility: 0 ok, 1 unknown, 2 incompatible
  int upgrade_compatibility;
};

struct RecommendResponse {
  RecommendStatus status;
  bool ranges_verified;
  bool physical_analysis_complete;
  std::vector<DomainFinding> parameters;
  std::vector<std::string> warnings;
  std::string summary;
  std::string rejection_reason;
};

bool recommend(const RecommendRequest& request, RecommendResponse& response, std::string& error);

}  // namespace atlas::tuning
