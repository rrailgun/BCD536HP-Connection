from typing import Optional

from pydantic import BaseModel


class AudioStatus(BaseModel):
    audio_connected: bool
    listeners: int


class HealthStatus(AudioStatus):
    status: str


class ScannerDisplay(BaseModel):
    connected: bool
    lines: list[str]
    signal: Optional[int] = None
    frequency: Optional[str] = None
    receiving: Optional[bool] = None
    system: Optional[str] = None
    department: Optional[str] = None
    channel: Optional[str] = None
    talkgroup: Optional[str] = None
    mode: Optional[str] = None
    service_type: Optional[str] = None
    modulation: Optional[str] = None
