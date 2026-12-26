"""Receive the scanner's periodic read-only PSI status over UDP."""

import asyncio
import logging
import socket
import xml.etree.ElementTree as ET

from app.schemas import ScannerDisplay

logger = logging.getLogger(__name__)
START = b"PSI,1000\r"
STOP = b"PSI,0\r"
END = b"</ScannerInfo>"


def parse_display(xml: bytes) -> ScannerDisplay:
    root = ET.fromstring(xml)
    if root.tag != "ScannerInfo":
        raise ValueError("Unexpected PSI response")

    def attribute(path, name):
        element = root.find(path)
        return element.get(name, "") if element is not None else ""

    lines = [
        attribute("ViewDescription/InfoArea1", "Text"),
        attribute("ViewDescription/InfoArea2", "Text"),
        attribute("System", "Name"),
        attribute("Department", "Name"),
    ]
    channel = next(
        (element for tag in ("ConvFrequency", "TGID", "SrchFrequency", "ToneOutChannel", "WxChannel")
         if (element := root.find(tag)) is not None), None,
    )
    overwrite = attribute("ViewDescription/OverWrite", "Text")
    if channel is not None and not overwrite:
        lines.extend([channel.get("Name", ""), channel.get("Freq", "") or channel.get("TGID", "")])
        lines.append(attribute("SiteFrequency", "Freq"))
    else:
        lines.append(overwrite)
    for element in root.findall("ViewDescription/PlainText") + root.findall("ViewDescription/PopupScreen"):
        lines.extend(element.get("Text", "").splitlines())
    lines = [line.strip() for line in lines if line.strip()]
    signal = attribute("Property", "Sig")
    mute = attribute("Property", "Mute")
    channel_data = channel.attrib if channel is not None else {}
    return ScannerDisplay(
        connected=True,
        lines=lines or [root.get("Mode", "Scanner ready")],
        signal=int(signal) if signal.isdigit() and 0 <= int(signal) <= 5 else None,
        frequency=(channel_data.get("Freq", "").strip() or attribute("SiteFrequency", "Freq").strip()) if not overwrite else None,
        receiving={"Unmute": True, "Mute": False}.get(mute),
        system=attribute("System", "Name") or None,
        department=attribute("Department", "Name") or None,
        channel=channel_data.get("Name") if not overwrite else None,
        talkgroup=channel_data.get("TGID") if not overwrite else None,
        mode=root.get("Mode"),
        service_type=channel_data.get("SvcType") if not overwrite else None,
        modulation=channel_data.get("Mod") if not overwrite else None,
    )


async def subscribe(settings, publish):
    loop = asyncio.get_running_loop()
    while True:
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as connection:
                connection.setblocking(False)
                await asyncio.wait_for(loop.sock_connect(connection, (settings.host, settings.port)), 5)
                try:
                    await loop.sock_sendall(connection, START)
                    buffer = None
                    deadline = loop.time() + 10
                    while True:
                        remaining = deadline - loop.time()
                        if remaining <= 0:
                            raise asyncio.TimeoutError
                        packet = await asyncio.wait_for(loop.sock_recv(connection, 65535), remaining)
                        if packet.startswith(b"PSI,<XML>,"):
                            buffer = b""
                            packet = packet[len(b"PSI,<XML>,"):].lstrip()
                        elif buffer is None:
                            if packet.startswith(b"PSI,NG") or packet.startswith(b"PSI,ERR"):
                                raise ConnectionError("Scanner rejected PSI subscription")
                            continue
                        buffer += packet
                        if len(buffer) > 65536:
                            buffer = None
                            continue
                        if END in buffer:
                            xml = buffer[:buffer.index(END) + len(END)]
                            buffer = None
                            try:
                                state = parse_display(xml)
                            except (ET.ParseError, ValueError):
                                continue
                            publish(state)
                            deadline = loop.time() + 10
                finally:
                    try:
                        connection.send(STOP)
                    except OSError:
                        pass
        except (OSError, asyncio.TimeoutError) as exc:
            logger.warning("Scanner PSI unavailable: %s; retrying in 5 seconds", exc)
            publish(ScannerDisplay(connected=False, lines=[]))
        await asyncio.sleep(5)
