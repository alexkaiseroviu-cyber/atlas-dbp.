# ADR 003 — Dedicated C.O.R.E. repository

## Status

Accepted (migration in progress)

## Context

`atlas-dbp.` hosts the prior Forza tuning workstation and was temporarily used to bootstrap a 3D scanning product. Shared naming collided with this repository’s identity. The owner requested a four-word acronym brand.

## Decision

1. The scanning product is named **C.O.R.E.** — **Capture · Optimize · Refine · Export**.
2. Host it in `alexkaiseroviu-cyber/core-scan`.
3. Keep Forza / legacy workstation content in this repository.

## Consequences

- Cloud agents should target `core-scan` for scanning-product milestones.
- This repo returns to the workstation / archive role.
