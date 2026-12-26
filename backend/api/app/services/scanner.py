import threading

from app.protocols.transport import command_bytes, serial_command, udp_command


class ScannerService:
    def __init__(self, settings):
        self.settings = settings
        self._lock = threading.Lock()

    def execute(self, command: str) -> str:
        payload = command_bytes(command)
        settings = self.settings
        with self._lock:
            if settings.serial:
                reply = serial_command(settings.serial, settings.baud,
                                       settings.timeout, payload)
            else:
                reply = udp_command(settings.host, settings.port,
                                    settings.timeout, payload)
        return reply.decode("utf-8", errors="replace").rstrip("\r\n")

    def read_display(self):
        """Request the physical LCD contents using the fixed STS query."""
        reply = self.execute("STS")
        fields = reply.split(",")
        # The response contains variable display line/mode pairs followed by
        # seven reserved fields and two backlight fields.
        display = fields[2:-9]
        if fields[0] != "STS" or len(display) < 2 or len(display) % 2:
            raise ValueError("Unexpected scanner display response")
        return [
            "".join(char if char.isprintable() and char != "\ufffd" else " "
                    for char in line.replace("\t", ",")).rstrip()
            for line in display[::2]
        ]
