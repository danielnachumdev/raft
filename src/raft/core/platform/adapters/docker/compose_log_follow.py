"""Shared ``docker compose logs -f`` line stream for CLI and serve."""

import select
import subprocess
import sys
from typing import Iterator, Optional, TextIO

from ..shell import Shell

# Match ``ComposeDiagnostics`` / ``DockerStack`` default when callers omit tail.
_DEFAULT_TAIL = 40
_POLL_SECONDS = 0.25


class ComposeLogFollow:
    """Yield Compose follow lines; optionally print them to a terminal."""

    def __init__(self, shell: Shell) -> None:
        self.sh = shell

    def iter_lines(self, *services: str, tail: int = _DEFAULT_TAIL) -> Iterator[str]:
        """Stream log lines until compose exits or the consumer calls ``close()``."""
        names = [s for s in services if s]
        if not names:
            return iter(())
        return _ComposeFollowStream(self._start(names, tail=tail))

    def to_terminal(
        self,
        *services: str,
        tail: int = _DEFAULT_TAIL,
        out: Optional[TextIO] = None,
    ) -> None:
        """Print follow lines until Ctrl+C or compose exits (CLI ``raft logs -f``)."""
        stream = out if out is not None else sys.stdout
        follow = self.iter_lines(*services, tail=tail)
        try:
            for line in follow:
                print(line, file=stream, flush=True)
        except KeyboardInterrupt:
            return
        finally:
            close = getattr(follow, "close", None)
            if callable(close):
                close()

    def _start(self, names: list[str], *, tail: int) -> subprocess.Popen:
        return self.sh.popen(
            [
                "docker",
                "compose",
                "logs",
                "-f",
                "--no-color",
                "--tail",
                str(tail),
                *names,
            ]
        )


class _ComposeFollowStream:
    """Closable line iterator; ``close()`` stops compose even during a blocked read."""

    def __init__(self, proc: subprocess.Popen) -> None:
        self._proc = proc
        self._closed = False

    def __iter__(self) -> "_ComposeFollowStream":
        return self

    def __next__(self) -> str:
        line = self._next_line()
        if line is not None:
            return line
        self.close()
        raise StopIteration

    def close(self) -> None:
        """Idempotent stop: mark closed and terminate the compose subprocess."""
        if self._closed:
            return
        self._closed = True
        self._stop(self._proc)

    def _next_line(self) -> Optional[str]:
        stdout = self._proc.stdout
        if stdout is None or self._closed:
            return None
        while not self._closed:
            if not self._ready(stdout):
                continue
            raw = self._readline(stdout)
            if raw is None:
                return None
            return raw.rstrip("\n")
        return None

    @staticmethod
    def _readline(stdout: TextIO) -> Optional[str]:
        try:
            raw = stdout.readline()
        except ValueError:
            return None
        return None if raw == "" else raw

    @staticmethod
    def _ready(stdout: TextIO, timeout: float = _POLL_SECONDS) -> bool:
        try:
            stdout.fileno()
        except (AttributeError, OSError, ValueError):
            return True
        try:
            return bool(select.select([stdout], [], [], timeout)[0])
        except (ValueError, OSError):
            return True

    @staticmethod
    def _stop(proc: subprocess.Popen) -> None:
        stdout = proc.stdout
        if stdout is not None and hasattr(stdout, "close"):
            try:
                stdout.close()
            except ValueError:
                pass
        if proc.poll() is not None:
            return
        proc.terminate()
        try:
            proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=2)
