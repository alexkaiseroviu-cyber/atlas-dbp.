# Engine Input Validation

The C++17 engine rejects non-finite or out-of-limit vehicle inputs before any composition.

Current sanity limits (not game-specific physical claims):

- mass_kg: [1, 100000]
- front_weight_fraction: [0.05, 0.95]
- wheelbase_m: [0.1, 20]
- track_m: [0.1, 10]
- tire_diameter_m: [0.05, 5]
- power_kw, torque_nm: [0, 100000]
- drivetrain: 0=FWD, 1=RWD, 2=AWD only

All built-in tuning ranges are currently `unconfirmed_fixture_only`. The `ATLAS_COMPOSE_REQUIRE_VERIFIED_RANGES` flag refuses composition until real evidence-backed ranges are loaded. Fixture composer output is available for integration testing and is never written into user-entered fields.

No unsupported physical assumptions are exposed as production results.
