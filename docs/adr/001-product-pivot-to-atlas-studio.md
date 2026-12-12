# ADR 001 — Pivot repository to ATLAS Studio

## Status

Accepted

## Context

The repository previously shipped an offline Forza tuning workstation (ATLAS-D.B.P). The product directive is to build a commercial mobile 3D scanning and asset production platform. The owner develops from a smartphone only (GitHub + cloud agents + EAS), and paid cloud services must not be activated without approval.

## Decision

1. Reposition the primary Expo application as **ATLAS Studio**.
2. Preserve the prior workstation under `legacy/workstation/` and `legacy-native/` rather than deleting it.
3. Use Expo + React Native for the product shell; native modules for camera now, AR/depth later.
4. Ship a **local preview reconstruction** pipeline that emits real meshes/exports while photogrammetry licensing is unresolved — clearly labeled as a fixture.
5. Prefer free-tier GitHub Actions + EAS; no paid reconstruction infra yet.

## Consequences

- CI validates the Studio app, not the legacy vehicle unit tests.
- Legacy engine CI runs when `legacy/workstation/**`, `scripts/test-engine-integration.sh`, or the workflow file change, and also via `workflow_dispatch`.
- End-to-end “scan → mesh → edit → export” works today with fixture reconstruction quality; commercial SfM/MVS remains a gated follow-up.
