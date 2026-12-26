import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api import audio, health, scanner
from app.config import Settings
from app.services.audio import AudioService
from app.services.scanner import ScannerService
from app.schemas import ScannerDisplay
from app.protocols.psi import subscribe
from app.services.history import TransmissionHistory


async def poll_display(app, service):
    while True:
        try:
            lines = await asyncio.to_thread(service.read_display)
            app.state.display = ScannerDisplay(connected=True, lines=lines)
        except (OSError, ValueError):
            app.state.display = ScannerDisplay(connected=False, lines=[])
        await asyncio.sleep(2)


def create_app(settings=None):
    @asynccontextmanager
    async def lifespan(app):
        config = settings or Settings()
        app.state.audio = AudioService(config.audio_url)
        app.state.display = ScannerDisplay(connected=False, lines=[])
        app.state.history = TransmissionHistory()

        def publish(state):
            app.state.display = state
            app.state.history.update(state)

        tasks = [
            asyncio.create_task(app.state.audio.run()),
            asyncio.create_task(
                poll_display(app, ScannerService(config)) if config.serial
                else subscribe(config, publish)
            ),
        ]
        try:
            yield
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)

    app = FastAPI(title="Uniden BCD536HP API", version="1.0.0", lifespan=lifespan)
    app.include_router(health.router)
    app.include_router(audio.router)
    app.include_router(scanner.router)
    return app


app = create_app()
