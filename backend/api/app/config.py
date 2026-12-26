from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SCANNER_")

    host: str
    port: int = Field(default=50536, ge=1, le=65535)
    serial: str = ""
    baud: int = Field(default=115200, gt=0)
    timeout: float = Field(default=3, gt=0)

    @property
    def audio_url(self) -> str:
        return f"rtsp://{self.host}/au:scanner.au"
