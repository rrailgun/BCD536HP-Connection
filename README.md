# Uniden BCD536HP Server

A FastAPI backend and React frontend for listening to a BCD536HP scanner and viewing its status. The API provides live audio, a read-only scanner display, signal status, and recent transmission history.

## Docker

On a Linux host with Docker and the Compose plugin:

```sh
cp .env.example .env
# Set SCANNER_HOST in .env to the scanner's IP address.
docker compose up -d --build
```

Open `http://<host-ip>:8080`. The API listens on `127.0.0.1:8000`; the frontend proxies API, WebSocket, and audio traffic. The containers use Linux host networking so the scanner can send audio to its negotiated UDP port.

Open `http://<host-ip>:8080/accessible` for a simplified, screen-reader-friendly audio player. Tab between Play/Pause and Volume. Use the arrow keys to change volume from 0 to 100 percent, then continue increasing it for up to 24 dB of audio boost.

```sh
docker compose logs -f
docker compose down
```

## Development

Start the backend with Python 3.10 or newer:

```sh
cd backend/api
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
SCANNER_HOST=192.168.1.54 uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Start the frontend in another terminal:

```sh
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The development server proxies API requests to port 8000. Set `VITE_API_BASE_URL` in `frontend/.env.local` to use a separately hosted API.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `SCANNER_HOST` | Required | Scanner IP or hostname |
| `SCANNER_PORT` | `50536` | Scanner UDP control port |
| `SCANNER_SERIAL` | Empty | Optional serial device for local development |
| `SCANNER_BAUD` | `115200` | Serial baud rate |
| `SCANNER_TIMEOUT` | `3` | Command timeout in seconds |

Docker Compose currently passes `SCANNER_HOST`, `SCANNER_PORT`, and `SCANNER_TIMEOUT` to the API.

## API

| Method | Path | Description |
| --- | --- | --- |
| WebSocket | `/api/v1/scanner/state` | Scanner, audio, and history updates |
| GET | `/api/v1/scanner/display` | Current scanner display |
| GET | `/api/v1/audio/status` | Audio connection and listener count |
| GET | `/api/v1/audio/stream` | Live MP3 stream |
| GET | `/health` | Audio readiness |
| GET | `/health/live` | Server liveness |

API documentation is available at http://127.0.0.1:8000/docs when running the backend directly.

The backend maintains one scanner audio connection and a PSI status subscription. Transmission history is kept in memory and clears when the backend restarts. The API does not expose scanner control commands. It has no built-in authentication or TLS.
