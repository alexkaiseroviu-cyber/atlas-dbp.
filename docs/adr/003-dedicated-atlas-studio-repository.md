# ADR 003 — Dedicated Scanwright repository

## Status

Accepted (migration in progress)

## Context

`atlas-dbp.` hosts the prior Forza tuning workstation and was temporarily used to bootstrap a 3D scanning product under the temporary name “ATLAS Studio”. Shared naming collided with this repository’s identity.

## Decision

1. The scanning product is named **Scanwright**.
2. Host it in `alexkaiseroviu-cyber/scanwright`.
3. Keep Forza / legacy workstation content in this repository.

## Consequences

- Cloud agents should target `scanwright` for scanning-product milestones.
- This repo returns to the workstation / archive role.
