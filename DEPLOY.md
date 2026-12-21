# Deploying Talo

Talo ships as a single-container full-stack app: Fastify + Socket.IO + SQLite (`node:sqlite`) serving both the API/WebSocket backend and the built React SPA (`apps/web/dist`) on the same origin.

## Quick Start — Render Free ($0/month)

1. Push this repository to GitHub (or GitLab).
2. In the [Render Dashboard](https://dashboard.render.com/), click **New → Blueprint** and select this repository.
3. Render detects [`render.yaml`](./render.yaml) and provisions the `talo` Docker web service on the **Free** plan with:
   - Health check at `GET /health`
   - Auto-generated `TALO_TOKEN_SECRET`
   - Same-origin API, WebSockets, and static SPA (`SERVE_STATIC_WEB=true`)
   - Security headers (Helmet + CSP), compression, and rate limiting enabled
4. Click **Apply** and wait for the Docker build to complete.

> **Important Note on Render Free Disk:** Free instances use an ephemeral filesystem (`/tmp/talo.sqlite`). Data persists while the container runs, but resets on redeploys or cold restarts. To keep accounts, custom presets, and match history permanently at `$0`, enable **Litestream + Cloudflare R2** below (or upgrade to a paid Render disk mounted at `/data` with `TALO_DB_PATH=/data/talo.sqlite`).

## Optional Persistent SQLite (Litestream + Cloudflare R2)

The Docker image includes Litestream (`scripts/docker-entrypoint.sh`) with `region: auto` and `force-path-style: true` pre-configured in `litestream.yml` for Cloudflare R2. When `LITESTREAM_BUCKET` and `LITESTREAM_ENDPOINT` are set, the container automatically restores the latest backup on startup and continuously replicates WAL changes.

1. Create a free [Cloudflare R2](https://developers.cloudflare.com/r2/) bucket (10 GB free tier).
2. Create an R2 API token with **Object Read & Write** permissions scoped to that bucket.
3. Add these environment variables in your host dashboard (Render Blueprint prompts for them automatically):
   - `LITESTREAM_BUCKET=<your-r2-bucket-name>`
   - `LITESTREAM_ENDPOINT=https://<your-account-id>.r2.cloudflarestorage.com`
   - `LITESTREAM_ACCESS_KEY_ID=<your-r2-access-key-id>`
   - `LITESTREAM_SECRET_ACCESS_KEY=<your-r2-secret-access-key>`
4. Redeploy. Check startup logs for:
   `[talo] Starting server under Litestream replication...`

## Environment Variables

| Variable | Default | Notes |
| --- | --- | --- |
| `NODE_ENV` | `development` | Set to `production` in hosted deploys. |
| `HOST` | `127.0.0.1` | Set to `0.0.0.0` in Docker. |
| `PORT` | `3001` | Provided automatically by Render / Railway / Fly. |
| `TALO_DB_PATH` | `./talo.sqlite` | Path to SQLite database file. |
| `TALO_TOKEN_SECRET` | auto (dev) | Required secret in production (auto-generated in `render.yaml`). |
| `TALO_ADMIN_USERNAMES` | `""` | Comma-separated usernames promoted to `admin` (unless manually demoted). |
| `SERVE_STATIC_WEB` | `false` | Set to `true` to serve `apps/web/dist` on the same origin. |
| `TRUST_PROXY` | `false` | Set to `true` behind Render / Railway / Cloudflare proxies. |
| `CORS_ORIGIN` | `*` (dev) | Required non-wildcard origin in prod when `SERVE_STATIC_WEB=false`. |
| `ENABLE_RATE_LIMIT` | `true` (non-test) | Protects auth, preset, and API routes. |
| `ALLOW_CLIENT_SEED` | `false` | Keep `false` in production (server uses CSPRNG seeds). |
| `MAX_ROOMS` | `500` | Soft cap on concurrent active rooms. |
| `MAX_SPECTATORS_PER_ROOM` | `30` | Cap on spectators per room. |
| `LOG_LEVEL` | `info` | Structured Pino log level. |
| `LITESTREAM_BUCKET` | `""` | R2 bucket name — enables Litestream with `LITESTREAM_ENDPOINT`. |
| `LITESTREAM_ENDPOINT` | `""` | R2 S3 endpoint (`https://<account-id>.r2.cloudflarestorage.com`). |

## Local Docker Smoke Test

```sh
docker build -t talo:local .
docker run --rm -p 3001:3001 \
  -e TALO_TOKEN_SECRET=local-test-secret-change-me \
  -e TALO_DB_PATH=/tmp/talo.sqlite \
  talo:local
```

Then open `http://127.0.0.1:3001` and verify `http://127.0.0.1:3001/health`.
