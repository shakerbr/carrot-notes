# CarrotNotes Self-Hosted Sync Server

A lightweight, zero-dependency reference sync server for **CarrotNotes** (`Cloud Server Sync`). Runs on Node.js 20+ or Docker and stores notes as plain JSON on disk (`data/notes.json` + `data/deleted/`).

## Quick Start (Docker Compose)

1. Generate a strong bearer token:

   ```bash
   export SYNC_TOKEN="$(openssl rand -hex 32)"
   ```

2. Start the server:

   ```bash
   cd sync-server
   docker compose up -d --build
   ```

3. Verify it is healthy:

   ```bash
   curl http://localhost:8787/health
   # {"status":"ok","notes":0}
   ```

4. In **CarrotNotes → Sync & Cloud → Cloud Server Sync**:
   - **API Endpoint URL:** `http://localhost:8787/sync` (or your HTTPS reverse-proxy URL, e.g. `https://notes-sync.example.com/sync`)
   - **Authentication Token:** the `SYNC_TOKEN` value from step 1
   - Click **Sync Cloud Now**.

## Quick Start (Node.js, no Docker)

```bash
cd sync-server
SYNC_TOKEN="$(openssl rand -hex 32)" DATA_DIR=./data PORT=8787 node server.mjs
```

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8787` | HTTP listen port |
| `HOST` | `0.0.0.0` | Bind address |
| `DATA_DIR` | `./data` | Folder where `notes.json` and `deleted/` are stored |
| `SYNC_TOKEN` | *(empty)* | Bearer token required on `/sync` endpoints (strongly recommended) |
| `MAX_BYTES` | `10485760` | Maximum JSON request body size in bytes (10 MiB) |

## API Contract

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | No | Health check (`{"status":"ok","notes":N}`) |
| `GET` | `/sync` | Bearer | Returns the stored JSON array of notes |
| `POST` | `/sync` | Bearer | Saves the JSON array of notes and archives removed notes in `deleted/` |
| `DELETE` | `/sync/deleted` | Bearer | Permanently clears archived notes in `deleted/` |

## Security Note

Put this server behind HTTPS (e.g., Caddy, Nginx, Traefik, or Tailscale Serve) if you expose it outside `localhost` or a private VPN.
