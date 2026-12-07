# Quality Gates

## Foundation
- [ ] iOS target builds with supported Xcode.
- [ ] Android debug target builds with pinned Gradle/Android toolchain.
- [ ] Six navigation destinations work.
- [ ] Dark, light, and system appearance work.
- [ ] Dynamic text sizing and accessible labels checked.
- [ ] No horizontal clipping at supported phone widths.

## Local data
- [ ] Data survives process termination and relaunch.
- [ ] Schema migrations tested.
- [ ] Invalid imports rejected without partial mutation.
- [ ] Backup/restore round trips preserve values and precision.

## Engine boundary
- [ ] Actual ABI reviewed before adapter implementation.
- [ ] ABI version and platform compatibility checked.
- [ ] Errors surfaced without fabricated fallback calculations.
- [ ] Integration tests call the real engine library.

## Analysis correctness
- [ ] A changed setup value is not automatically classified as better or worse.
- [ ] Lower measured lap time is treated as improvement.
- [ ] Performance claims require valid measured data and comparable context.

## Release
- [ ] iOS and Android release builds verified.
- [ ] Offline behavior tested with network access disabled.
- [ ] No accounts, telemetry, cloud sync, or remote runtime dependencies.
