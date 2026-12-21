# AGENTS.md — scripts/

Small helpers that are **not** part of the `raft` CLI.

## Layout

| Path | Purpose |
|------|---------|
| [setup/](setup/AGENTS.md) | Contributor setup — prerequisites + capa install |
| [release/](release/AGENTS.md) | Release SPA bake + wheel (`build_release_wheel.sh`; semver lives in actions) |
| [hosts/](hosts/AGENTS.md) | Temporary local hosts mappings for `publicHost` browser checks |
| [serve_demo/](serve_demo/AGENTS.md) | Demo home + Docker-free serve adapters for the `pr-screenshots` skill |

## Common commands

```bash
./scripts/setup/setup.sh                 # full: prerequisites + capa install
./scripts/setup/prerequisites.sh         # tooling only
sudo python3 scripts/hosts/hosts.py hold
.cursor/skills/pr-screenshots/scripts/pr-screenshots demo up
.cursor/skills/pr-screenshots/scripts/pr-screenshots proof /tmp/raft-pr-proof --shots status
python3 scripts/serve_demo/seed_home.py /tmp/raft-demo/home
bash scripts/release/build_release_wheel.sh v0.0.0 dist   # CI / local wheel check
```
