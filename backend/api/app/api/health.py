from fastapi import APIRouter, Request, Response

from app.schemas import HealthStatus

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthStatus,
            responses={503: {"model": HealthStatus}})
async def health(request: Request, response: Response):
    audio = request.app.state.audio
    if not audio.connected:
        response.status_code = 503
    return HealthStatus(status="ready" if audio.connected else "degraded",
                        audio_connected=audio.connected,
                        listeners=len(audio.listeners))


@router.get("/health/live")
async def liveness():
    return {"status": "alive"}
