"""Unit tests for ``ComposeLogFollow`` process lifecycle."""

from __future__ import annotations

import subprocess
import sys
import threading
import time
from unittest.mock import MagicMock, patch

from raft.core.platform.adapters.docker.compose_log_follow import ComposeLogFollow
from raft.core.platform.adapters.shell import Shell

from tests.unit.base import RaftTestCase


class TestComposeLogFollow(RaftTestCase):
    def _follow(self) -> ComposeLogFollow:
        return ComposeLogFollow(Shell(self.tmp_path))

    def test_iter_lines_empty_services_yields_nothing(self) -> None:
        follow = self._follow()
        with patch.object(follow.sh, "popen") as popen:
            assert list(follow.iter_lines()) == []
        popen.assert_not_called()

    def test_iter_lines_closes_stdout(self) -> None:
        follow = self._follow()
        stdout = self._readline_stdout(["z\n"])
        proc = MagicMock()
        proc.stdout = stdout
        proc.poll.return_value = 0
        with patch.object(follow.sh, "popen", return_value=proc):
            assert list(follow.iter_lines("app")) == ["z"]
        stdout.close.assert_called_once()

    def test_iter_lines_stops_process_on_close(self) -> None:
        follow = self._follow()
        proc = MagicMock()
        proc.stdout = self._readline_stdout(["one\n"])
        proc.poll.return_value = None
        proc.wait.side_effect = [subprocess.TimeoutExpired(cmd="x", timeout=2), 0]
        with patch.object(follow.sh, "popen", return_value=proc):
            assert list(follow.iter_lines("app", tail=3)) == ["one"]
        proc.terminate.assert_called_once()
        proc.kill.assert_called_once()

    def test_iter_lines_none_stdout(self) -> None:
        follow = self._follow()
        proc = MagicMock()
        proc.stdout = None
        proc.poll.return_value = 0
        with patch.object(follow.sh, "popen", return_value=proc):
            assert list(follow.iter_lines("app")) == []

    def test_close_while_blocked_waiting_terminates_subprocess(self) -> None:
        """Consumer abort while blocked on the next line must kill compose."""
        follow = self._follow()
        proc = self._one_line_then_sleep_proc()
        try:
            self._assert_close_unblocks_and_stops(follow, proc)
        finally:
            self._ensure_dead(proc)

    def _assert_close_unblocks_and_stops(self, follow, proc) -> None:
        with patch.object(follow.sh, "popen", return_value=proc):
            stream = follow.iter_lines("app")
            assert next(stream) == "one"
            reader = threading.Thread(target=self._drain, args=(stream,), daemon=True)
            reader.start()
            time.sleep(0.1)
            stream.close()
            reader.join(timeout=3)
        assert not reader.is_alive()
        assert proc.poll() is not None

    @staticmethod
    def _drain(stream) -> None:
        try:
            next(stream, None)
        except Exception:
            return

    @staticmethod
    def _one_line_then_sleep_proc() -> subprocess.Popen:
        return subprocess.Popen(
            [
                sys.executable,
                "-c",
                "import sys,time; print('one', flush=True); time.sleep(120)",
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )

    @staticmethod
    def _ensure_dead(proc: subprocess.Popen) -> None:
        if proc.poll() is not None:
            return
        proc.kill()
        proc.wait(timeout=2)

    @staticmethod
    def _readline_stdout(lines: list[str]) -> MagicMock:
        stdout = MagicMock()
        stdout.fileno.side_effect = OSError("no fd")
        stdout.readline.side_effect = [*lines, ""]
        return stdout

    def test_close_is_idempotent(self) -> None:
        follow = self._follow()
        proc = MagicMock()
        proc.stdout = self._readline_stdout(["a\n"])
        proc.poll.return_value = 0
        with patch.object(follow.sh, "popen", return_value=proc):
            stream = follow.iter_lines("app")
            assert next(stream) == "a"
            stream.close()
            stream.close()
        proc.terminate.assert_not_called()

    def test_readline_value_error_ends_stream(self) -> None:
        follow = self._follow()
        stdout = MagicMock()
        stdout.fileno.side_effect = OSError("no fd")
        stdout.readline.side_effect = ValueError("closed")
        proc = MagicMock()
        proc.stdout = stdout
        proc.poll.return_value = 0
        with patch.object(follow.sh, "popen", return_value=proc):
            assert list(follow.iter_lines("app")) == []

    def test_ready_select_error_still_reads(self) -> None:
        follow = self._follow()
        stdout = MagicMock()
        stdout.fileno.return_value = 3
        stdout.readline.side_effect = ["x\n", ""]
        proc = MagicMock()
        proc.stdout = stdout
        proc.poll.return_value = 0
        with patch.object(follow.sh, "popen", return_value=proc):
            with patch(
                "raft.core.platform.adapters.docker.compose_log_follow.select.select",
                side_effect=OSError("bad fd"),
            ):
                assert list(follow.iter_lines("app")) == ["x"]

    def test_stop_closes_stdout_value_error_and_kills(self) -> None:
        follow = self._follow()
        stdout = MagicMock()
        stdout.fileno.side_effect = OSError("no fd")
        stdout.readline.side_effect = ["y\n", ""]
        stdout.close.side_effect = ValueError("already closed")
        proc = MagicMock()
        proc.stdout = stdout
        proc.poll.return_value = None
        proc.wait.side_effect = [subprocess.TimeoutExpired(cmd="x", timeout=2), 0]
        with patch.object(follow.sh, "popen", return_value=proc):
            assert list(follow.iter_lines("app")) == ["y"]
        stdout.close.assert_called()
        proc.kill.assert_called_once()

    def test_poll_timeout_then_line(self) -> None:
        follow = self._follow()
        stdout = MagicMock()
        stdout.fileno.return_value = 3
        stdout.readline.side_effect = ["z\n", ""]
        proc = MagicMock()
        proc.stdout = stdout
        proc.poll.return_value = 0
        with patch.object(follow.sh, "popen", return_value=proc):
            with patch(
                "raft.core.platform.adapters.docker.compose_log_follow.select.select",
                side_effect=[([], [], []), ([stdout], [], [])],
            ):
                assert list(follow.iter_lines("app")) == ["z"]

    def test_close_during_poll_exits_without_readline(self) -> None:
        follow = self._follow()
        proc = self._never_ready_proc()
        with patch.object(follow.sh, "popen", return_value=proc):
            stream = follow.iter_lines("app")
            with patch(
                "raft.core.platform.adapters.docker.compose_log_follow.select.select",
                return_value=([], [], []),
            ):
                self._close_while_draining(stream)
        proc.terminate.assert_called()

    def _close_while_draining(self, stream) -> None:
        reader = threading.Thread(target=self._drain, args=(stream,), daemon=True)
        reader.start()
        time.sleep(0.15)
        stream.close()
        reader.join(timeout=3)
        assert not reader.is_alive()

    @staticmethod
    def _never_ready_proc() -> MagicMock:
        stdout = MagicMock()
        stdout.fileno.return_value = 3
        stdout.readline.side_effect = AssertionError("should not read")
        proc = MagicMock(stdout=stdout)
        proc.poll.return_value = None
        proc.wait.return_value = 0
        return proc
