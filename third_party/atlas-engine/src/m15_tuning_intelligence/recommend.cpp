#include "recommend.hpp"
#include "../m13_game_adapters/adapter.hpp"
#include "fp_env.hpp"
#include <cmath>

namespace atlas::tuning {
namespace {

bool game_ok(int game, std::string& error) {
  if (game < 0 || game >= atlas::adapters::kGameCount) {
    error = "invalid game";
    return false;
  }
  return true;
}

}  // namespace

bool recommend(const RecommendRequest& request, RecommendResponse& response, std::string& error) {
  response = RecommendResponse{};
  response.status = RecommendStatus::Error;

  // 1. Validate game
  if (!game_ok(request.game, error)) {
    response.rejection_reason = error;
    return false;
  }

  // 2-3. Validate vehicle identity/specs (physical)
  std::string e;
  if (!atlas::phase2::validate_vehicle(request.vehicle, e)) {
    error = e;
    response.rejection_reason = e;
    return false;
  }

  // 4-5. Build / upgrade compatibility
  if (request.upgrade_compatibility < 0 || request.upgrade_compatibility > 2) {
    error = "invalid upgrade_compatibility (expected 0, 1, or 2)";
    response.rejection_reason = error;
    return false;
  }
  if (request.upgrade_compatibility == 2) {
    error = "build contains verified incompatible upgrade";
    response.rejection_reason = error;
    response.status = RecommendStatus::Unavailable;
    return false;
  }
  if (request.upgrade_compatibility == 1) {
    response.warnings.push_back("Upgrade compatibility is unknown; physical analysis continues but game recommendations stay gated.");
  }

  // 6. Validate discipline
  Discipline disc = request.discipline;
  if (static_cast<int>(disc) < 0 || static_cast<int>(disc) >= static_cast<int>(Discipline::Count)) {
    error = "invalid discipline";
    response.rejection_reason = error;
    return false;
  }

  // 7. Resolve evidence / parameter definitions
  atlas::adapters::GameAdapter adapter{};
  if (!atlas::adapters::make_adapter(static_cast<atlas::adapters::GameId>(request.game), adapter, e)) {
    error = e;
    response.rejection_reason = e;
    return false;
  }
  response.ranges_verified = adapter.ranges_verified;

  if (request.require_verified_game_sliders && !adapter.ranges_verified) {
    response.warnings.push_back("Verified game slider ranges are not available; returning physical analysis with evidence-insufficient game recommendations.");
  }

  atlas::m2::ChassisState chassis{};
  if (!atlas::m2::build_chassis(request.vehicle, request.cg_height_m, request.has_cg_height, chassis, e)) {
    error = e;
    response.rejection_reason = e;
    return false;
  }

  DomainContext ctx{};
  ctx.chassis = chassis;
  ctx.discipline = disc;
  ctx.profile = discipline_profile(disc);
  ctx.ranges_verified = adapter.ranges_verified;
  ctx.has_baseline = request.has_baseline;
  ctx.baseline = request.baseline;
  ctx.has_tire_temps = request.has_tire_temps;
  ctx.tire_temp_front_c = request.tire_temp_front_c;
  ctx.tire_temp_rear_c = request.tire_temp_rear_c;
  ctx.has_target_speed = request.has_target_speed;
  ctx.target_speed_kph = request.target_speed_kph;
  ctx.has_redline = request.has_redline;
  ctx.redline_rpm = request.redline_rpm;
  ctx.requested_gear_count = request.gear_count;

  // 8-12. Domain calculations
  std::vector<DomainFinding> findings;
  auto run = [&](bool (*fn)(const DomainContext&, std::vector<DomainFinding>&, std::string&), const char* name) -> bool {
    std::string de;
    if (!fn(ctx, findings, de)) {
      error = std::string(name) + ": " + de;
      response.rejection_reason = error;
      return false;
    }
    return true;
  };

  if (!run(analyze_tire_pressure, "tire_pressure")) return false;
  if (!run(analyze_gearing, "gearing")) return false;
  if (!run(analyze_alignment, "alignment")) return false;
  if (!run(analyze_arb, "arb")) return false;
  if (!run(analyze_springs_ride, "springs")) return false;
  if (!run(analyze_damping, "damping")) return false;
  if (!run(analyze_aero, "aero")) return false;
  if (!run(analyze_braking, "braking")) return false;
  if (!run(analyze_differential, "differential")) return false;

  // 13. Attach confidence / provenance — already set per finding.
  // When require_verified_game_sliders and ranges are not verified, demote Available game-mapped
  // findings (none currently claim Available without verification).
  int physical_numeric = 0;
  int insufficient = 0;
  int available = 0;
  for (auto& f : findings) {
    if (!adapter.ranges_verified && f.availability == Availability::Available) {
      f.availability = Availability::EvidenceInsufficient;
      f.evidence = EvidenceKind::UnconfirmedFixture;
      f.confidence = Confidence::None;
      if (f.warning.empty()) {
        f.warning = "Game slider recommendation blocked: ranges are not verified.";
      }
    }
    if (f.availability == Availability::PhysicalOnly && f.has_proposed && std::isfinite(f.proposed)) ++physical_numeric;
    else if (f.availability == Availability::EvidenceInsufficient) ++insufficient;
    else if (f.availability == Availability::Available) ++available;
  }

  response.parameters = std::move(findings);
  response.physical_analysis_complete = physical_numeric > 0 || available > 0;

  // 14. Status
  if (available > 0 && insufficient == 0) {
    response.status = RecommendStatus::Success;
    response.summary = "Recommendations produced with verified game ranges where applicable.";
  } else if (physical_numeric > 0) {
    response.status = RecommendStatus::Partial;
    response.summary = "Physical tuning analysis complete. Game-slider recommendations remain evidence-gated until verified ranges exist.";
  } else if (insufficient > 0) {
    response.status = RecommendStatus::Unavailable;
    response.summary = "Insufficient evidence for actionable recommendations.";
  } else {
    response.status = RecommendStatus::Partial;
    response.summary = "Analysis completed with limited applicability.";
  }

  response.summary += " Discipline=";
  response.summary += discipline_name(disc) ? discipline_name(disc) : "?";
  response.summary += "; game=";
  {
    const char* gn = atlas::adapters::game_name(static_cast<atlas::adapters::GameId>(request.game));
    response.summary += gn ? gn : "?";
  }

  error.clear();
  return true;
}

}  // namespace atlas::tuning
