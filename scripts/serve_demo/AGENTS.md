# AGENTS.md — scripts/serve_demo

PII-safe demo data home + Docker-free `raft serve` for **UI PR Proof**. Dummy inventory only (`demo-api`, `192.0.2.0/24`, `*.demo.example`). Never point `RAFT_DATA_HOME` at a real operator home or `~/.raft`.

## Agent rule (required)

**Any PR that changes SPA UI must ship Proof screenshots.** Do this as part of opening/finishing the PR — do not wait to be asked. Skip only when the PR has no UI delta (pure API/docs/CI).

**Do not capture or attach every demo route.** Choose only the SPA surfaces this PR changes (or that prove the bugfix). A new page → `--shots that-page` (and `--extra` if it is not in the built-in catalog yet). A small UI tweak on the status dashboard → `--shots status`, not the whole app.

When the change is a visual delta versus `main`, capture **before** (merge-base) and **after** (PR branch) of those same surfaces. Raft UI PRs need **desktop and ~390px mobile**, in **light and dark**, labeled `Before — …` / `After — …`. Same viewport and theme when comparing.

Attach those selected PNGs into the **PR description** Proof section via `attach_to_pr.sh` (`gh pr edit --attach`). **Never** use `gh pr comment --attach` for Proof screenshots.

## Fast path

From the feature worktree, one command bakes each revision’s SPA, starts isolated before/after demo serves, seeds dummy data, captures only the requested shots, and writes uniquely named files plus `manifest.txt`:

```bash
scripts/serve_demo/proof.sh /tmp/raft-pr-proof --shots status
# A dialog or other control that the plain page shot does not open:
scripts/serve_demo/proof.sh /tmp/raft-pr-proof --shots firewall \
  --click "Add rule"
# Page missing on the before revision:
scripts/serve_demo/proof.sh /tmp/raft-pr-proof \
  --before-shots status --shots inbox
scripts/serve_demo/attach_to_pr.sh <PR_NUMBER> --manifest /tmp/raft-pr-proof/manifest.txt
```

`--click` / `--fill` apply to the **after** capture. Use `--before-click` / `--before-fill` when the before surface needs the same interaction. `--fill TEXT` types into the open dialog.

`proof.sh` picks free ports near 8821 and a throwaway `RAFT_DATA_HOME` under `/tmp/raft-demo`. It stops the serves when capture finishes. Pass `--keep` to leave them running. Default layouts are `desktop,mobile`; pass `--layouts desktop` only when a shot is desktop-only.

After-only capture (no before stack):

```bash
scripts/serve_demo/demo.sh up --root .
# prints RAFT_DEMO_URL, RAFT_DEMO_PORT, RAFT_DATA_HOME, RAFT_DEMO_STATE
source /tmp/raft-demo/raft/env.sh   # name matches the checkout folder
scripts/serve_demo/screenshots.sh /tmp/raft-pr-shots --shots status
RAFT_DEMO_LAYOUT=mobile scripts/serve_demo/screenshots.sh /tmp/raft-pr-shots-mobile --shots status
scripts/serve_demo/demo.sh down --root .
```

## Manual flow

Use this when a demo serve is already running.

```bash
# 1) Bake, seed, serve (or demo.sh up --root .)
cd src/spa && npm run build && cd ../..
python3 scripts/serve_demo/seed_home.py /tmp/raft-demo/home
RAFT_DATA_HOME=/tmp/raft-demo/home uv run python scripts/serve_demo/serve.py --port 8821

# 2) Capture ONLY the shots this PR needs (light + dark by default)
scripts/serve_demo/screenshots.sh /tmp/raft-pr-shots --shots status
# Mobile:
RAFT_DEMO_LAYOUT=mobile scripts/serve_demo/screenshots.sh /tmp/raft-pr-shots --shots status
# Dialog:
# scripts/serve_demo/screenshots.sh /tmp/raft-pr-shots --shots firewall --click "Add rule"
# New route not in the catalog yet:
# scripts/serve_demo/screenshots.sh /tmp/raft-pr-shots \
#   --shots my-page --extra my-page:/my-page

# 3) Attach those files into the PR body Proof (not comments)
scripts/serve_demo/attach_to_pr.sh <PR_NUMBER> \
  /tmp/raft-pr-shots/status-light.png#'Status light' \
  /tmp/raft-pr-shots/status-dark.png#'Status dark'
```

Before and after files must not share a basename. `proof.sh` prefixes `before-` and `after-`. Mobile and tablet files add `-mobile` / `-tablet`. `attach_to_pr.sh` rejects duplicate basenames and removes leftover relative `./….png` lines after GitHub rewrites the attachments.

## Built-in `--shots` names

Print the live table anytime:

```bash
scripts/serve_demo/screenshots.sh --list-shots
```

| Name | Path | Notes |
| ---- | ---- | ----- |
| `status` | `/` | Dashboard status + Trends |
| `dashboard` | `/` | Alias of `status` |
| `add-service` | `/add-service` | |
| `deploy` | `/deploy` | |
| `events` | `/events` | |
| `inbox` | `/inbox` | Operator inbox |
| `settings` | `/settings` | General settings |
| `settings-storage` | `/settings#settings-storage` | Viewport shot after scrolling Storage into view |
| `settings-updates` | `/settings#settings-updates` | Check for updates |
| `notifications` | `/settings/notifications` | |
| `alerts` | `/settings/alerts` | |
| `firewall` | `/settings/edge-access` | |
| `rbac` | `/settings/rbac` | |
| `service` | `/service/<id>` | Needs demo `demo-api` service id |

### Intentional omissions

| Surface | Why omitted |
| ------- | ----------- |
| `/login` | Server-owned sign-in; demo serve has dashboard auth off |
| `/forbidden` | Permission-denied page; use `--extra forbidden:/forbidden` when that surface changed |

### Adding shots for new feature PRs

When a PR adds a new SPA route on `main`, add a permanent `--shots` name in `screenshots.sh` in that same PR (or a follow-up `noBump` docs PR). Until merge, use `--extra name:/path`. Do not wait for a separate catalog PR if the route ships with the feature.

## Notes

- **Auth:** the seeded demo home leaves dashboard auth off. Do not point helpers at a password/OAuth dashboard.
- **Themes:** `RAFT_THEMES` or `--themes light dark`. SPA key `localStorage['raft-serve-theme']`. Only `light` and `dark`.
- **Layouts:** `RAFT_DEMO_LAYOUT` or `--layout desktop|tablet|mobile`. Defaults: desktop `1440 900`, tablet `820 1180`, mobile `390 844`. `RAFT_DEMO_VIEWPORT="WIDTH HEIGHT"` overrides the size.
- **Seed:** `seed_home.py` writes `demo-*` Apps, firewall, alerts, notifications, events, metrics, and an access log. `--extra-apps N` adds N `demo-svcNN` HTTP Apps for SPA perf checks.
- **Docker-free serve:** `serve.py` stubs status collection and Settings → Storage purge preview. Element-only crops of `#settings-storage` can come out blank; hash shots scroll the section into view and capture the viewport. Other shots are full-page.
- **Charts:** capture waits until visible Trends plots have drawn SVG paths, so the first light shot is not an empty chart frame.
- **WSL / agent-browser:** `screenshots.sh` rewrites unwritable `XDG_RUNTIME_DIR` to `/tmp/raft-ab-runtime`, and looks under nvm if the Windows npm `agent-browser` shim is first on `PATH`.
- **Busy default port:** `demo.sh` / `proof.sh` pick a free port and a throwaway data home. Do not reuse a live `raft serve` on the operator host.
