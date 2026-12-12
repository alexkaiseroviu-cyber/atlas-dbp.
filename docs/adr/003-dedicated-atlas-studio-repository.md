# ADR 003 — Dedicated ATLAS Studio repository

## Status

Accepted (migration in progress)

## Context

`atlas-dbp.` hosts the prior Forza tuning workstation and was temporarily used to bootstrap ATLAS Studio. Continuing both products in one repo mixes CI, legal drafts, EAS, and ownership.

## Decision

1. Move ATLAS Studio to `alexkaiseroviu-cyber/atlas-studio`.
2. Keep Forza / legacy workstation content in this repository.
3. New Studio feature work happens in the dedicated repo.

## Consequences

- Cloud agents should target `atlas-studio` for product milestones.
- This repo can restore primary focus to the workstation / archive role.
