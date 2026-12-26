import asyncio

from fastapi import APIRouter, Request, WebSocket, WebSocketDisconnect

from app.schemas import ScannerDisplay

router = APIRouter(prefix="/api/v1/scanner", tags=["Scanner"])


@router.get("/display", response_model=ScannerDisplay)
async def display(request: Request):
    return request.app.state.display


@router.websocket("/state")
async def state(websocket: WebSocket):
    await websocket.accept()
    previous = None
    try:
        while True:
            audio = websocket.app.state.audio
            snapshot = {
                "display": websocket.app.state.display.model_dump(),
                "history": list(websocket.app.state.history.entries),
                "audio": {"audio_connected": audio.connected, "listeners": len(audio.listeners)},
            }
            if snapshot != previous:
                await asyncio.wait_for(websocket.send_json(snapshot), 5)
                previous = snapshot
            try:
                message = await asyncio.wait_for(websocket.receive(), 0.25)
            except asyncio.TimeoutError:
                continue
            if message["type"] == "websocket.disconnect":
                return
            await websocket.close(code=1008)
            return
    except (WebSocketDisconnect, OSError, asyncio.TimeoutError):
        return
