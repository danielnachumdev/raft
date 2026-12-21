#!/usr/bin/env python3
"""Start an isolated Docker-free raft serve for PR screenshots.

Bakes the SPA, seeds a throwaway RAFT_DATA_HOME under /tmp/raft-demo,
picks a free port, and leaves serve running until `down`. Never points
at a real operator home.
"""

import argparse
import json
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from port_picker import PortPicker
from web_modules import NodeModules

SCRIPT_DIR = Path(__file__).resolve().parent
DEMO_ROOT = Path("/tmp/raft-demo")


class DemoStack:
    def __init__(self, root: Path, name: str) -> None:
        self.root = root.resolve()
        self.name = name
        self.dir = DEMO_ROOT / name
        self.home = self.dir / "home"
        self.meta_path = self.dir / "stack.json"
        self._logs: list = []

    def up(self, port: int | None) -> dict:
        if self._healthy_existing():
            meta = self._read_meta()
            print(f"reusing demo stack {self.name}")
            self._print_exports(meta)
            return meta
        self.down()
        self._prepare()
        chosen = port or PortPicker().free(8821)
        return self._launch(chosen)

    def down(self) -> None:
        if self.meta_path.exists():
            self._stop(self._read_meta().get("pid"))
            self.meta_path.unlink(missing_ok=True)
            print(f"stopped demo stack {self.name}")
        self._close_logs()

    def env(self) -> None:
        self._print_exports(self._read_meta())

    def _prepare(self) -> None:
        self._guard_home()
        if self.dir.exists():
            shutil.rmtree(self.dir)
        self.dir.mkdir(parents=True, exist_ok=True)
        self._ensure_venv()
        NodeModules().ensure(self.root / "src" / "spa")
        self._bake_spa()
        self._seed_home()

    def _launch(self, port: int) -> dict:
        pid = self._start(port)
        meta = self._meta(port, pid)
        self.meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
        try:
            self._wait_ready(meta)
            self._write_state(meta)
        except BaseException:
            self.down()
            raise
        self._write_env(meta)
        self._print_exports(meta)
        return meta

    def _meta(self, port: int, pid: int) -> dict:
        return {
            "name": self.name,
            "root": str(self.root),
            "port": port,
            "url": f"http://127.0.0.1:{port}",
            "home": str(self.home),
            "state": str(self.dir / "state.json"),
            "pid": pid,
        }

    def _guard_home(self) -> None:
        real = (Path.home() / ".raft").resolve()
        if self.home.resolve() == real:
            raise SystemExit("refusing to use the real ~/.raft as a demo home")

    def _ensure_venv(self) -> None:
        if self._python().exists():
            return
        print(f"uv sync --frozen in {self.root}")
        subprocess.check_call(["uv", "sync", "--frozen"], cwd=self.root)

    def _python(self) -> Path:
        return self.root / ".venv" / "bin" / "python"

    def _bake_spa(self) -> None:
        spa = self.root / "src" / "spa"
        print(f"npm run build in {spa}")
        subprocess.check_call(["npm", "run", "build"], cwd=spa)
        index = self.root / "src/raft/core/platform/share/serve/spa/index.html"
        if not index.is_file():
            raise SystemExit(f"SPA bake did not produce {index}")

    def _seed_home(self) -> None:
        subprocess.check_call(
            [sys.executable, str(self._script("seed_home.py")), str(self.home)],
        )

    def _script(self, name: str) -> Path:
        local = self.root / "scripts" / "serve_demo" / name
        if local.is_file():
            return local
        return SCRIPT_DIR / name

    def _start(self, port: int) -> int:
        env = os.environ.copy()
        env["RAFT_DATA_HOME"] = str(self.home)
        proc = subprocess.Popen(
            [str(self._python()), str(self._script("serve.py")), "--port", str(port)],
            cwd=self.root,
            env=env,
            stdout=self._log("serve.log"),
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        return proc.pid

    def _wait_ready(self, meta: dict) -> None:
        deadline = time.time() + 60
        while time.time() < deadline:
            if self._status_ok(meta["url"]):
                return
            time.sleep(0.3)
        self._fail("demo serve did not become ready")

    def _write_state(self, meta: dict) -> None:
        service = self._demo_service(meta["url"])
        payload = {"service": service, "url": meta["url"], "home": meta["home"]}
        Path(meta["state"]).write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    def _demo_service(self, url: str) -> str:
        with urllib.request.urlopen(url + "/api/status", timeout=5) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        for app in payload.get("apps") or []:
            name = str(app.get("name") or "")
            if name == "demo-api" or name.endswith("demo-api"):
                return str(app.get("service") or name)
        raise SystemExit("demo status has no demo-api service")

    def _write_env(self, meta: dict) -> None:
        lines = [
            f"export RAFT_DEMO_URL={meta['url']}",
            f"export RAFT_DEMO_PORT={meta['port']}",
            f"export RAFT_DATA_HOME={meta['home']}",
            f"export RAFT_DEMO_STATE={meta['state']}",
        ]
        (self.dir / "env.sh").write_text("\n".join(lines) + "\n", encoding="utf-8")

    def _print_exports(self, meta: dict) -> None:
        print(f"RAFT_DEMO_URL={meta['url']}")
        print(f"RAFT_DEMO_PORT={meta['port']}")
        print(f"RAFT_DATA_HOME={meta['home']}")
        print(f"RAFT_DEMO_STATE={meta['state']}")
        print(f"source {self.dir / 'env.sh'}")

    def _healthy_existing(self) -> bool:
        if not self.meta_path.exists():
            return False
        meta = self._read_meta()
        if meta.get("root") != str(self.root):
            return False
        return self._status_ok(meta["url"])

    def _status_ok(self, url: str) -> bool:
        try:
            with urllib.request.urlopen(url + "/api/status", timeout=2) as resp:
                return 200 <= resp.status < 400
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            return False

    def _read_meta(self) -> dict:
        if not self.meta_path.exists():
            raise SystemExit(f"no demo stack named {self.name}; run demo.sh up first")
        return json.loads(self.meta_path.read_text(encoding="utf-8"))

    def _log(self, name: str):
        handle = open(self.dir / name, "w", encoding="utf-8")
        self._logs.append(handle)
        return handle

    def _close_logs(self) -> None:
        for handle in self._logs:
            handle.close()
        self._logs.clear()

    def _stop(self, pid: object) -> None:
        if not isinstance(pid, int):
            return
        self._signal(pid, signal.SIGTERM)
        if self._wait_exit(pid):
            return
        self._signal(pid, signal.SIGKILL)

    def _signal(self, pid: int, sig: int) -> None:
        try:
            os.killpg(pid, sig)
        except ProcessLookupError:
            return

    def _wait_exit(self, pid: int) -> bool:
        for _ in range(20):
            try:
                os.killpg(pid, 0)
            except ProcessLookupError:
                return True
            time.sleep(0.1)
        return False

    def _fail(self, message: str) -> None:
        path = self.dir / "serve.log"
        if path.exists():
            print(f"--- {path} ---", file=sys.stderr)
            print(path.read_text(encoding="utf-8")[-2000:], file=sys.stderr)
        raise SystemExit(message)


def _default_name(root: Path) -> str:
    return root.resolve().name.replace("/", "-")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("up", "down", "env"))
    parser.add_argument("--root", default=".", help="checkout to serve")
    parser.add_argument("--name", default="", help="stack name under /tmp/raft-demo")
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    root = Path(args.root)
    name = args.name or _default_name(root)
    stack = DemoStack(root, name)
    if args.action == "up":
        stack.up(args.port or None)
    elif args.action == "down":
        stack.down()
    else:
        stack.env()


if __name__ == "__main__":
    main()
