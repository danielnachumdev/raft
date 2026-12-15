"""SSE framing for ``Logs.follow`` lines (serve live log stream)."""

import asyncio
from typing import AsyncIterator, Iterator, Optional


class LogSseStream:
    """Format follow lines as Server-Sent Events."""

    @staticmethod
    async def events(lines: Iterator[str]) -> AsyncIterator[str]:
        """Yield SSE chunks; always ``close()`` the follow stream on exit."""
        try:
            while True:
                line = await asyncio.to_thread(LogSseStream._next_line, lines)
                if line is None:
                    return
                yield LogSseStream._event(line)
        finally:
            LogSseStream._close(lines)

    @staticmethod
    def _next_line(lines: Iterator[str]) -> Optional[str]:
        try:
            return next(lines)
        except StopIteration:
            return None

    @staticmethod
    def _close(lines: Iterator[str]) -> None:
        close = getattr(lines, "close", None)
        if callable(close):
            close()

    @staticmethod
    def _event(line: str) -> str:
        # One SSE data field per log line; strip CR so framing stays intact.
        return f"data: {line.replace(chr(13), '')}\n\n"
