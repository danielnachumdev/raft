# AGENTS.md — UI PR screenshots

PII-safe Proof screenshots use the **pr-screenshots** skill and [`pr-screenshots.yaml`](../../pr-screenshots.yaml). Run `capa install` first. Dummy inventory only (`demo-api`, `192.0.2.0/24`, `*.demo.example`). Never point `RAFT_DATA_HOME` at a real operator home or `~/.raft`.

Product adapters stay here: `seed_home.py` writes the demo home, and `serve.py` runs Docker-free `raft serve`. Capture, demo stacks, proof, and attach live in the skill.

## Agent rule

Any PR that changes SPA UI must ship Proof screenshots of **those changed surfaces only**. Raft UI PRs need desktop and ~390px mobile, in light and dark. Capture before (merge-base) and after (PR branch) when the change is visual versus `main`. Attach into the PR **body**. Never use `gh pr comment --attach`.

```bash
SKILL=.cursor/skills/pr-screenshots/scripts/pr-screenshots
$SKILL list-shots
$SKILL proof /tmp/raft-pr-proof --shots status
$SKILL attach <PR_NUMBER> --manifest /tmp/raft-pr-proof/manifest.txt
```

Default proof layouts are desktop and mobile. Pass `--layouts desktop` only when a shot is desktop-only. Hash shots such as `settings-storage` scroll the section into view and capture the viewport. The demo serve leaves dashboard auth off.

A route missing from the catalog uses `--extra name:/path` until it lands on `main`; then add it to `pr-screenshots.yaml`. Intentional omissions: `/login` and `/forbidden`.
