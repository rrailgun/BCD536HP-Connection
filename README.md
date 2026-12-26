# Uniden BCD536HP monorepo

The backend in `backend/api/` provides shared live MP3 audio. The read-only scanner display uses a PSI subscription. The React frontend in `frontend/` provides a simple browser console for streaming and audio connection status.

## Prerequisites

- Python 3.10 or newer
- FFmpeg is bundled through the Python dependencies on supported platforms. A system FFmpeg installation is also supported.
- Node.js LTS and npm, installed with [nvm](https://github.com/nvm-sh/nvm)

## Raspberry Pi with Docker

Use 64-bit Raspberry Pi OS with Docker Engine, the Docker Compose plugin, and cron installed. The backend uses Linux host networking so the scanner can send RTP to its negotiated UDP port. Ports 8000 and 8080 must be available on the Pi.

From the repository root on the Pi, create the configuration and set the scanner address:

```sh
cp .env.example .env
# Edit .env to set SCANNER_HOST to your scanner's Wi-Fi address.
docker compose up -d --build
python3 scripts/install-boot-cron.py
```

Open `http://<raspberry-pi-ip>:8080` from a device on your network. The backend binds to the Pi's loopback interface on port 8000, and the web server forwards API, WebSocket, and audio requests. The cron installer uses the current user's crontab and requires that user to be able to run Docker without sudo. Run the installer with sudo if using root's crontab. Enable the cron service on the Pi if it is not already running.

The installer adds a single tagged `@reboot` entry and preserves other cron jobs. At boot, the script waits for Docker and starts previously built images. Compose also restarts containers after a crash or daemon restart. Boot output is written to `boot.log` in the repository. To inspect and operate the stack:

```sh
docker compose ps
docker compose logs -f
docker compose up -d --build  # after changing the application
docker compose down           # stop the stack
crontab -l                    # inspect the boot entry
```

Do not run another direct scanner audio client at the same time. The scanner provides one RTSP session. The transmission history is stored in memory and clears when the API restarts.

## Start the backend

```sh
cd backend/api
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
SCANNER_HOST=192.168.1.50 python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## Start the frontend

In another terminal from the repository root:

```sh
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The Vite development server proxies `/api` and `/health` to `http://127.0.0.1:8000`. For a separately hosted API, copy `frontend/.env.example` to `frontend/.env.local` and set `VITE_API_BASE_URL`.

Interactive API docs are at http://127.0.0.1:8000/docs. Run one Uvicorn worker per scanner so the server maintains one RTSP audio connection.

The backend negotiates the scanner's single-port UDP RTP stream using Python and passes the 8 kHz G.711 µ-law audio to FFmpeg for MP3 encoding. This follows the [Uniden RTSP specification](https://info.uniden.com/twiki/pub/UnidenMan4/SDS200FirmwareUpdate/RTSP.pdf). Close other direct RTSP clients (such as VLC) before starting the server.

## Frontend features

- Live audio stream and connection/listener status
- Live read-only radio display
- API error display and responsive layout

## Backend configuration

| Environment variable | Default | Description |
| --- | --- | --- |
| `SCANNER_HOST` | Required | Scanner hostname or IP for audio and UDP control |
| `SCANNER_PORT` | `50536` | UDP control port |
| `SCANNER_SERIAL` | Empty | Optional serial control device |
| `SCANNER_BAUD` | `115200` | Serial baud rate |
| `SCANNER_TIMEOUT` | `3` | Command timeout in seconds |

## API routes

| Method | Path | Description |
| --- | --- | --- |
| WebSocket | `/api/v1/scanner/state` | Push cached display and audio status on changes |
| GET | `/api/v1/scanner/display` | Cached LCD lines and display connection status |
| GET | `/health` | Audio readiness, 503 when unavailable |
| GET | `/health/live` | Server liveness |
| GET | `/api/v1/audio/status` | Audio state and listener count |
| GET | `/api/v1/audio/stream` | `audio/mpeg` stream |

The browser receives state over one read-only WebSocket. The scanner display endpoint accepts no commands or arguments. Serial-only configurations use a fixed STS query every two seconds. The backend subscribes once to one-second PSI updates over UDP; scanner control transport code is retained internally. The API has no built-in authentication or TLS. Expose it only on a trusted network or behind an authenticated reverse proxy. Disable proxy buffering for streaming.

