"""Reuse an existing SPA node_modules tree when the lockfile matches."""

import filecmp
import os
import shutil
import subprocess
from pathlib import Path


class NodeModules:
    def ensure(self, spa: Path) -> None:
        vite = spa / "node_modules" / ".bin" / "vite"
        if vite.exists():
            return
        donor = self._donor(spa)
        if donor is not None:
            self._link(spa, donor)
            return
        self._npm_ci(spa)

    def _link(self, spa: Path, donor: Path) -> None:
        target = spa / "node_modules"
        if target.is_symlink() or target.is_file():
            target.unlink()
        elif target.exists():
            shutil.rmtree(target)
        target.symlink_to(donor, target_is_directory=True)
        print(f"reused node_modules from {donor}")

    def _donor(self, spa: Path) -> Path | None:
        lock = spa / "package-lock.json"
        for candidate in self._candidates(spa):
            if self._matches(lock, candidate):
                return candidate.resolve()
        return None

    def _matches(self, lock: Path, candidate: Path) -> bool:
        donor_lock = candidate.parent / "package-lock.json"
        vite = candidate / ".bin" / "vite"
        if not (vite.exists() and lock.exists() and donor_lock.exists()):
            return False
        return filecmp.cmp(lock, donor_lock, shallow=False)

    def _candidates(self, spa: Path) -> list[Path]:
        found: list[Path] = []
        override = os.environ.get("RAFT_NODE_MODULES")
        if override:
            found.append(Path(override))
        main_modules = self._main_checkout_modules(spa)
        if main_modules is not None:
            found.append(main_modules)
        found.extend(self._worktree_modules())
        return found

    def _worktree_modules(self) -> list[Path]:
        root = Path("/home/danielnachumdev/dev/projects")
        if not root.is_dir():
            return []
        return sorted(root.glob("raft*/src/spa/node_modules"))

    def _main_checkout_modules(self, spa: Path) -> Path | None:
        try:
            common = subprocess.check_output(
                ["git", "-C", str(spa), "rev-parse", "--git-common-dir"],
                text=True,
            ).strip()
        except (subprocess.CalledProcessError, FileNotFoundError):
            return None
        common_path = Path(common)
        if not common_path.is_absolute():
            common_path = (spa / common_path).resolve()
        return common_path.parent / "src" / "spa" / "node_modules"

    def _npm_ci(self, spa: Path) -> None:
        npm = shutil.which("npm")
        if npm is None:
            raise SystemExit("npm not found; install Node or set RAFT_NODE_MODULES")
        print(f"npm ci in {spa}")
        subprocess.check_call([npm, "ci"], cwd=spa)
