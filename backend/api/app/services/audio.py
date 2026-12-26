import asyncio
import contextlib
import logging
import shutil

from imageio_ffmpeg import get_ffmpeg_exe

from app.protocols.rtsp import ScannerAudioConnection


class AudioService:
    def __init__(self, url):
        self.url = url
        self.listeners = set()
        self.connected = False

    def publish(self, chunk):
        for queue in tuple(self.listeners):
            if queue.full():
                # Disconnect lagging clients rather than accumulating latency.
                self.listeners.discard(queue)
                while not queue.empty():
                    queue.get_nowait()
                queue.put_nowait(None)
            else:
                queue.put_nowait(chunk)

    async def run(self):
        while True:
            try:
                async with ScannerAudioConnection(self.url) as connection:
                    await self._encode(connection)
            except (OSError, asyncio.TimeoutError, RuntimeError) as exc:
                logging.warning("Audio unavailable: %s; retrying in 3s", exc)
            finally:
                self.connected = False
                self.publish(None)
                self.listeners.clear()
            await asyncio.sleep(3)

    async def _encode(self, connection):
        process = await asyncio.create_subprocess_exec(
            shutil.which("ffmpeg") or get_ffmpeg_exe(),
            "-nostdin", "-hide_banner", "-loglevel", "warning",
            "-f", "mulaw", "-ar", "8000", "-ac", "1",
            "-probesize", "32", "-analyzeduration", "0", "-i", "pipe:0",
            "-vn", "-ac", "1", "-ar", "22050",
            "-codec:a", "libmp3lame", "-b:a", "64k",
            "-reservoir", "0", "-write_xing", "0",
            "-id3v2_version", "0", "-flush_packets", "1",
            "-f", "mp3", "pipe:1", stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
        )
        tasks = [
            asyncio.create_task(self._feed_encoder(connection, process.stdin)),
            asyncio.create_task(self._read_encoder(process.stdout)),
            asyncio.create_task(connection.keep_alive()),
        ]
        try:
            completed, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for task in completed:
                task.result()
            raise ConnectionError("Audio stream ended")
        finally:
            self.connected = False
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            # Python 3.9 communicate() does not close stdin when input is None.
            process.stdin.close()
            try:
                await asyncio.wait_for(process.communicate(), 3)
            except asyncio.TimeoutError:
                with contextlib.suppress(ProcessLookupError):
                    process.kill()
                await process.communicate()

    async def _feed_encoder(self, connection, writer):
        while True:
            writer.write(await connection.read_payload())
            await writer.drain()

    async def _read_encoder(self, reader):
        while True:
            chunk = await asyncio.wait_for(reader.read(4096), 20)
            if not chunk:
                raise ConnectionError("FFmpeg stream ended")
            self.connected = True
            self.publish(chunk)

    async def stream(self, queue):
        try:
            while True:
                try:
                    chunk = await asyncio.wait_for(queue.get(), 25)
                except asyncio.TimeoutError:
                    return
                if chunk is None:
                    return
                yield chunk
        finally:
            self.listeners.discard(queue)
