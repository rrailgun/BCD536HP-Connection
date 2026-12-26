from collections import deque
from datetime import datetime, timezone


class TransmissionHistory:
    """Keep the last 20 observed receive events in memory."""

    def __init__(self):
        self.entries = deque(maxlen=20)
        self.active_key = None

    def update(self, display):
        if not display.connected or display.receiving is not True:
            self.active_key = None
            return

        key = (display.system, display.department, display.channel,
               display.frequency, display.talkgroup)
        if not any(key[2:]):
            return
        if key != self.active_key:
            self.entries.appendleft({
                "started_at": datetime.now(timezone.utc).isoformat(),
                "system": display.system,
                "department": display.department,
                "channel": display.channel,
                "frequency": display.frequency,
                "talkgroup": display.talkgroup,
            })
            self.active_key = key
