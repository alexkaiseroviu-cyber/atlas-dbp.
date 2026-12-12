# Backend plan (not activated)

Cloud reconstruction, auth, and object storage are **designed but not deployed**.

## Planned free-tier shape

- **API:** Cloudflare Workers or similar free tier (activate only with owner approval)
- **Metadata DB:** SQLite/D1 or free Postgres tier
- **Object storage:** R2/S3-compatible free tier for captures + exports
- **Jobs:** queue table + worker that never runs paid GPU without approval
- **Auth:** magic link / OAuth later; local-only today

## API sketch

- `POST /v1/sessions` — create capture session metadata
- `POST /v1/sessions/:id/frames` — signed upload URLs (never store blobs in DB rows)
- `POST /v1/jobs` — enqueue reconstruction
- `GET /v1/jobs/:id` — status/progress
- `DELETE /v1/jobs/:id` — cancel
- `GET /v1/assets` — library metadata
- `GET /v1/assets/:id/download` — signed download

## Current client behavior

The mobile app runs a **local preview reconstructor** and on-device library so the product works offline during development. Cloud endpoints will plug into the same `ReconstructionJob` / `AssetRecord` contracts.
