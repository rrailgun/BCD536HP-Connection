import asyncio

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from app.schemas import AudioStatus

router = APIRouter(prefix="/api/v1/audio", tags=["Audio"])


@router.get("/status", response_model=AudioStatus)
async def status(request: Request):
    audio = request.app.state.audio
    return AudioStatus(audio_connected=audio.connected, listeners=len(audio.listeners))


@router.get("/stream", response_class=StreamingResponse,
            responses={200: {"content": {"audio/mpeg": {}}},
                       503: {"description": "Scanner audio unavailable"}})
async def stream(request: Request):
    audio = request.app.state.audio
    if not audio.connected:
        raise HTTPException(503, "Scanner audio unavailable")
    queue = asyncio.Queue(maxsize=32)
    audio.listeners.add(queue)
    return StreamingResponse(audio.stream(queue), media_type="audio/mpeg",
                             headers={"Cache-Control": "no-store",
                                      "X-Accel-Buffering": "no"})
