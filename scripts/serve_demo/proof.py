#!/usr/bin/env python3
"""Capture before/after Proof screenshots with isolated demo serves.

From the feature worktree:

  scripts/serve_demo/proof.sh /tmp/raft-pr-proof --shots status
  scripts/serve_demo/proof.sh /tmp/raft-pr-proof --shots firewall \\
    --click "Add rule"
"""

import argparse
import os
import subprocess
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))

from demo_stack import DemoStack


class ProofRun:
    def __init__(self, args: argparse.Namespace) -> None:
        self.args = args
        self.repo = self._repo_root(Path(args.root))
        self.out = Path(args.out).resolve()
        self.before_dir = Path("/tmp/raft-proof-before") / self.repo.name
        self.stacks: list[DemoStack] = []

    def run(self) -> None:
        self.out.mkdir(parents=True, exist_ok=True)
        before = DemoStack(self._before_root(), f"{self.repo.name}-proof-before")
        after = DemoStack(self.repo, f"{self.repo.name}-proof-after")
        self.stacks = [before, after]
        try:
            self._capture_pair(before, after)
            self._write_manifest()
            if self.args.attach:
                self._attach(self.args.attach)
        finally:
            if not self.args.keep:
                self._teardown()

    def _capture_pair(self, before: DemoStack, after: DemoStack) -> None:
        before.down()
        after.down()
        before_meta = before.up(None)
        after_meta = after.up(None)
        shots = self.args.before_shots or self.args.shots
        self._capture("before", before_meta, shots, self.args.before_steps)
        self._capture("after", after_meta, self.args.shots, self.args.steps)

    def _teardown(self) -> None:
        for stack in self.stacks:
            stack.down()
        self._remove_before_worktree()

    def _capture(self, label: str, meta: dict, shots: str, steps: list) -> None:
        for layout in self._layouts():
            env = os.environ.copy()
            env["RAFT_DEMO_URL"] = meta["url"]
            env["RAFT_DEMO_PORT"] = str(meta["port"])
            env["RAFT_DATA_HOME"] = meta["home"]
            env["RAFT_DEMO_STATE"] = meta["state"]
            env["RAFT_DEMO_LAYOUT"] = layout
            env["AGENT_BROWSER_SESSION"] = f"raft-proof-{label}-{layout}-{os.getpid()}"
            cmd = self._shot_cmd(label, shots, steps, layout)
            print(" ".join(cmd))
            subprocess.check_call(cmd, cwd=self.repo, env=env)

    def _shot_cmd(self, label: str, shots: str, steps: list, layout: str) -> list[str]:
        cmd = [
            str(SCRIPT_DIR / "screenshots.sh"),
            str(self.out),
            "--shots",
            shots,
            "--themes",
            self.args.themes,
            "--label",
            label,
            "--layout",
            layout,
        ]
        for extra in self.args.extra:
            cmd.extend(["--extra", extra])
        for kind, value in steps:
            cmd.extend([f"--{kind}", value])
        return cmd

    def _layouts(self) -> list[str]:
        raw = self.args.layouts.replace(",", " ")
        layouts = [item for item in raw.split() if item]
        allowed = {"desktop", "tablet", "mobile"}
        bad = [item for item in layouts if item not in allowed]
        if not layouts or bad:
            raise SystemExit("--layouts must be desktop, tablet, and/or mobile")
        return layouts

    def _write_manifest(self) -> None:
        lines = []
        for path in sorted(self.out.glob("*.png")):
            lines.append(f"{path}#{self._caption(path.name)}")
        manifest = self.out / "manifest.txt"
        manifest.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")
        print(f"wrote {manifest}")

    def _caption(self, name: str) -> str:
        stem = name[:-4] if name.endswith(".png") else name
        label = ""
        rest = stem
        if stem.startswith("before-") or stem.startswith("after-"):
            label, rest = stem.split("-", 1)
        pretty = rest.replace("-", " ")
        if label:
            return f"{label.capitalize()} — {pretty}"
        return pretty

    def _attach(self, pr: str) -> None:
        manifest = self.out / "manifest.txt"
        specs = [line.strip() for line in manifest.read_text(encoding="utf-8").splitlines() if line.strip()]
        if not specs:
            raise SystemExit("no screenshots to attach")
        subprocess.check_call(
            [str(SCRIPT_DIR / "attach_to_pr.sh"), pr, "--manifest", str(manifest)],
            cwd=self.repo,
        )

    def _before_root(self) -> Path:
        sha = self._before_sha()
        if sha == self._git(["rev-parse", "HEAD"]):
            return self.repo
        self._ensure_before_worktree(sha)
        return self.before_dir

    def _before_sha(self) -> str:
        if self.args.before:
            return self._git(["rev-parse", self.args.before])
        try:
            return self._git(["merge-base", "HEAD", "origin/main"])
        except subprocess.CalledProcessError:
            return self._git(["rev-parse", "origin/main"])

    def _ensure_before_worktree(self, sha: str) -> None:
        if self.before_dir.exists():
            current = self._worktree_head()
            if current == sha:
                return
            self._remove_before_worktree()
        self.before_dir.parent.mkdir(parents=True, exist_ok=True)
        subprocess.check_call(
            ["git", "-C", str(self.repo), "worktree", "add", "--detach", str(self.before_dir), sha]
        )

    def _worktree_head(self) -> str:
        return subprocess.check_output(
            ["git", "-C", str(self.before_dir), "rev-parse", "HEAD"],
            text=True,
        ).strip()

    def _remove_before_worktree(self) -> None:
        if not self.before_dir.exists():
            return
        subprocess.call(
            ["git", "-C", str(self.repo), "worktree", "remove", "--force", str(self.before_dir)]
        )

    def _repo_root(self, start: Path) -> Path:
        out = subprocess.check_output(
            ["git", "-C", str(start), "rev-parse", "--show-toplevel"],
            text=True,
        ).strip()
        return Path(out)

    def _git(self, args: list[str]) -> str:
        return subprocess.check_output(["git", "-C", str(self.repo), *args], text=True).strip()


def _ordered_steps(argv: list[str], flags: dict[str, str]) -> list[tuple[str, str]]:
    steps: list[tuple[str, str]] = []
    i = 0
    while i < len(argv):
        kind = flags.get(argv[i])
        if kind and i + 1 < len(argv):
            steps.append((kind, argv[i + 1]))
            i += 2
            continue
        i += 1
    return steps


def _parse() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out")
    parser.add_argument("--shots", required=True)
    parser.add_argument("--before-shots", default="")
    parser.add_argument("--before", default="")
    parser.add_argument("--root", default=".")
    parser.add_argument("--themes", default="light,dark")
    parser.add_argument("--layouts", default="desktop,mobile")
    parser.add_argument("--extra", action="append", default=[])
    parser.add_argument("--keep", action="store_true")
    parser.add_argument("--attach", default="")
    args = parser.parse_args()
    args.steps = _ordered_steps(sys.argv[1:], {"--click": "click", "--fill": "fill"})
    args.before_steps = _ordered_steps(
        sys.argv[1:],
        {"--before-click": "click", "--before-fill": "fill"},
    )
    return args


def main() -> None:
    ProofRun(_parse()).run()


if __name__ == "__main__":
    main()
