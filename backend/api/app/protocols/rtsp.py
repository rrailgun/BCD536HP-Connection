"""Uniden scanner RTSP negotiation and G.711 µ-law RTP audio reception."""

import asyncio
import contextlib
import logging
import socket
from urllib.parse import urlsplit

logger = logging.getLogger(__name__)


def mulaw_payload(packet: bytes) -> bytes:
    """Extract static RTP payload type 0 (8 kHz mono PCMU)."""
    if len(packet) < 12 or packet[0] >> 6 != 2 or (packet[1] & 0x7F) != 0:
        return b""

    start = 12 + 4 * (packet[0] & 0x0F)
    if start > len(packet):
        return b""
    if packet[0] & 0x10:
        if start + 4 > len(packet):
            return b""
        extension_words = int.from_bytes(packet[start + 2:start + 4], "big")
        start += 4 + 4 * extension_words

    end = len(packet)
    if packet[0] & 0x20:
        padding = packet[-1]
        if not padding or padding > end - start:
            return b""
        end -= padding

    return packet[start:end]


class ScannerAudioConnection:
    """One RTSP session with the scanner's single UDP audio port."""

    request_timeout = 5
    audio_timeout = 20

    def __init__(self, url: str):
        self.url = url
        self.control_url = url.rstrip("/") + "/"
        self.reader = None
        self.writer = None
        self.rtp_socket = None
        self.sequence = 0
        self.session = None
        self.keepalive_interval = 25

    async def __aenter__(self):
        try:
            address = urlsplit(self.url)
            self.reader, self.writer = await asyncio.wait_for(
                asyncio.open_connection(address.hostname, address.port or 554,
                                        family=socket.AF_INET),
                self.request_timeout,
            )
            await self._request("OPTIONS", self.url)
            headers, description = await self._request(
                "DESCRIBE", self.url, {"Accept": "application/sdp"},
            )
            media = [
                line.split()
                for line in description.decode("ascii", errors="replace").splitlines()
                if line.startswith("m=audio ")
            ]
            if not any(len(fields) >= 4 and fields[2] == "RTP/AVP" and "0" in fields[3:]
                       for fields in media):
                raise ConnectionError("Scanner did not advertise PCMU audio")

            self.control_url = headers.get("content-base", self.control_url).rstrip("/") + "/"

            self.rtp_socket = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            self.rtp_socket.bind((self.writer.get_extra_info("sockname")[0], 0))
            self.rtp_socket.setblocking(False)
            client_port = self.rtp_socket.getsockname()[1]

            # The scanner rejects FFmpeg's RTP/AVP/UDP and paired client ports.
            headers, _ = await self._request(
                "SETUP", self.control_url + "trackID=1",
                {"Transport": f"RTP/AVP;unicast;client_port={client_port}"},
            )
            session = headers.get("session", "")
            self.session = session.split(";", 1)[0].strip()
            if not self.session:
                raise ConnectionError("RTSP SETUP did not return a session")

            for parameter in session.split(";")[1:]:
                key, _, value = parameter.strip().partition("=")
                if key.lower() == "timeout" and value.isdigit():
                    self.keepalive_interval = max(1, min(25, int(value) / 2))

            transport = {}
            for parameter in headers.get("transport", "").split(";"):
                key, separator, value = parameter.partition("=")
                if separator:
                    transport[key.strip().lower()] = value.strip()
            try:
                server_port = int(transport["server_port"].split("-", 1)[0])
                if not 1 <= server_port <= 65535:
                    raise ValueError
            except (KeyError, ValueError) as exc:
                raise ConnectionError("RTSP SETUP did not return a valid RTP port") from exc
            peer_ip = self.writer.get_extra_info("peername")[0]
            self.rtp_socket.connect((peer_ip, server_port))

            await self._request("PLAY", self.control_url, {"Range": "npt=0.000-"})
            return self
        except BaseException:
            await self.close()
            raise

    async def __aexit__(self, exc_type, exc_value, traceback):
        await self.close()

    async def _request(self, method, url, additional_headers=None):
        try:
            return await asyncio.wait_for(
                self._exchange(method, url, additional_headers or {}),
                self.request_timeout,
            )
        except asyncio.TimeoutError as exc:
            raise ConnectionError(f"RTSP {method} timed out") from exc
        except (asyncio.IncompleteReadError, asyncio.LimitOverrunError) as exc:
            raise ConnectionError(f"RTSP {method} returned an incomplete response") from exc

    async def _exchange(self, method, url, additional_headers):
        self.sequence += 1
        headers = {"CSeq": str(self.sequence), "User-Agent": "ScannerConsole/1.0"}
        if self.session:
            headers["Session"] = self.session
        headers.update(additional_headers)
        lines = [f"{method} {url} RTSP/1.0"]
        lines.extend(f"{name}: {value}" for name, value in headers.items())
        self.writer.write(("\r\n".join(lines) + "\r\n\r\n").encode("ascii"))
        await self.writer.drain()

        response = await self.reader.readuntil(b"\r\n\r\n")
        status, *header_lines = response.decode("ascii", errors="replace").splitlines()
        reply_headers = {}
        for line in header_lines:
            name, separator, value = line.partition(":")
            if separator:
                reply_headers[name.lower()] = value.strip()

        try:
            length = int(reply_headers.get("content-length", "0"))
            if not 0 <= length <= 65536:
                raise ValueError
        except ValueError as exc:
            raise ConnectionError(f"RTSP {method} returned an invalid content length") from exc
        body = await self.reader.readexactly(length)
        if reply_headers.get("cseq") != str(self.sequence):
            raise ConnectionError(f"RTSP {method} received an unexpected CSeq")
        if not status.startswith("RTSP/1.0 200 "):
            raise ConnectionError(f"RTSP {method} rejected: {status}")
        logger.debug("RTSP %s succeeded", method)
        return reply_headers, body

    async def read_payload(self):
        loop = asyncio.get_running_loop()
        deadline = loop.time() + self.audio_timeout
        while True:
            remaining = deadline - loop.time()
            if remaining <= 0:
                raise ConnectionError("Scanner sent no PCMU audio packets")
            try:
                packet = await asyncio.wait_for(
                    loop.sock_recv(self.rtp_socket, 65536), remaining,
                )
            except asyncio.TimeoutError as exc:
                raise ConnectionError("Scanner sent no PCMU audio packets") from exc
            payload = mulaw_payload(packet)
            if payload:
                return payload

    async def keep_alive(self):
        while True:
            await asyncio.sleep(self.keepalive_interval)
            await self._request("GET_PARAMETER", self.control_url)

    async def close(self):
        if self.writer is not None:
            if self.session:
                with contextlib.suppress(OSError, ConnectionError):
                    await self._request("TEARDOWN", self.control_url)
            self.writer.close()
            with contextlib.suppress(OSError):
                await self.writer.wait_closed()
        if self.rtp_socket is not None:
            self.rtp_socket.close()
