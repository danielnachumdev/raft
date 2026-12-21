#!/usr/bin/env bash
# Full-page SPA screenshots via agent-browser for UI PR Proof.
#
# Capture only the surfaces the current PR needs — do not dump every route.
#
# Usage:
#   scripts/serve_demo/screenshots.sh --list-shots
#   scripts/serve_demo/screenshots.sh OUTDIR --shots status,service [--themes light dark]
#   scripts/serve_demo/screenshots.sh OUTDIR --shots firewall --click "Add rule"
#   RAFT_SHOTS=inbox,events scripts/serve_demo/screenshots.sh OUTDIR
#
# Built-in shot names → paths (see --list-shots):
#   status            /
#   add-service       /add-service
#   deploy            /deploy
#   events            /events
#   inbox             /inbox
#   settings          /settings
#   settings-storage  /settings#settings-storage
#   settings-updates  /settings#settings-updates
#   notifications     /settings/notifications
#   alerts            /settings/alerts
#   firewall          /settings/edge-access
#   rbac              /settings/rbac
#   service           /service/<demo-api>
#
# New pages: --extra name:/path   or  RAFT_EXTRA_SHOTS=name:/path
#
# Env:
#   RAFT_DEMO_URL        default http://127.0.0.1:${RAFT_DEMO_PORT:-8821}
#   RAFT_DEMO_PORT       default 8821
#   RAFT_DEMO_LAYOUT     desktop | tablet | mobile (default desktop)
#   RAFT_DEMO_VIEWPORT   override "WIDTH HEIGHT"
#   RAFT_DEMO_STATE      seed state JSON (default /tmp/raft-demo/<checkout>/state.json)
#   RAFT_DEMO_SERVICE    override service id for the service shot
#   RAFT_SHOTS           comma-separated shot names (required unless --shots)
#   RAFT_EXTRA_SHOTS     comma-separated name:/path extras
#   RAFT_THEMES          space/comma themes (default light dark)
#   RAFT_SHOT_LABEL      optional filename prefix, e.g. before or after
#   XDG_RUNTIME_DIR      default /tmp/raft-ab-runtime (WSL-friendly)
#
# Layout defaults:
#   desktop → 1440 900   (filenames: status-light.png)
#   tablet  → 820 1180   (filenames: status-light-tablet.png)
#   mobile  → 390 844    (filenames: status-light-mobile.png)
#
# Requires: agent-browser and a seeded Docker-free demo serve.
# Dummy inventory only — never point RAFT_DATA_HOME at a real operator home.
set -euo pipefail

USAGE='usage: screenshots.sh OUTDIR --shots name[,name...] [--themes light dark] [--extra name:/path]
              [--label before|after] [--layout desktop|tablet|mobile] [--click TEXT] [--fill TEXT]
       screenshots.sh --list-shots'

SHOTS_CSV=${RAFT_SHOTS:-}
THEMES_RAW=${RAFT_THEMES:-light dark}
EXTRA_CSV=${RAFT_EXTRA_SHOTS:-}
LABEL=${RAFT_SHOT_LABEL:-}
LAYOUT=${RAFT_DEMO_LAYOUT:-desktop}
LIST_SHOTS=0
OUT=
STEPS=()

list_shot_catalog() {
  local service=${1:-<service>}
  cat <<EOF
Built-in --shots catalog (pick only surfaces this PR changes):

  name              path
  ----------------  --------------------------------
  status            /
  dashboard         /                         (alias)
  add-service       /add-service
  deploy            /deploy
  events            /events
  inbox             /inbox
  settings          /settings
  settings-storage  /settings#settings-storage
  settings-updates  /settings#settings-updates
  notifications     /settings/notifications
  alerts            /settings/alerts
  firewall          /settings/edge-access
  rbac              /settings/rbac
  service           /service/${service}

service needs demo state or RAFT_DEMO_SERVICE.
Intentional omission: /forbidden and /login (use --extra when that surface changed).
New feature routes: add a permanent entry here when merging to main
(or use --extra name:/path until then).
EOF
}

builtin_shot_names() {
  echo "status dashboard add-service deploy events inbox settings settings-storage settings-updates notifications alerts firewall rbac service"
}

if [[ "${1:-}" == "--list-shots" ]]; then
  LIST_SHOTS=1
  shift
elif [[ $# -gt 0 && "$1" != --* ]]; then
  OUT=$1
  shift
fi

while [[ $# -gt 0 ]]; do
  case "$1" in
    --list-shots)
      LIST_SHOTS=1
      shift
      ;;
    --shots)
      SHOTS_CSV=${2:?--shots needs a comma-separated list}
      shift 2
      ;;
    --themes)
      shift
      THEMES_RAW=
      while [[ $# -gt 0 && "$1" != --* ]]; do
        if [[ -n "$THEMES_RAW" ]]; then
          THEMES_RAW="${THEMES_RAW} $1"
        else
          THEMES_RAW=$1
        fi
        shift
      done
      [[ -n "$THEMES_RAW" ]] || { echo "--themes needs a value" >&2; exit 1; }
      ;;
    --extra)
      if [[ -n "$EXTRA_CSV" ]]; then
        EXTRA_CSV="${EXTRA_CSV},${2:?--extra needs name:/path}"
      else
        EXTRA_CSV=${2:?--extra needs name:/path}
      fi
      shift 2
      ;;
    --label)
      LABEL=${2:?--label needs a value}
      shift 2
      ;;
    --layout)
      LAYOUT=${2:?--layout needs desktop, tablet, or mobile}
      shift 2
      ;;
    --click)
      STEPS+=("click:${2:?--click needs button text}")
      shift 2
      ;;
    --fill)
      STEPS+=("fill:${2:?--fill needs text}")
      shift 2
      ;;
    light|dark)
      THEMES_RAW="$*"
      break
      ;;
    *)
      echo "unknown arg: $1" >&2
      echo "$USAGE" >&2
      exit 1
      ;;
  esac
done

case "$LAYOUT" in
  desktop) DEFAULT_VIEWPORT="1440 900"; SUFFIX="" ;;
  tablet)  DEFAULT_VIEWPORT="820 1180"; SUFFIX="-tablet" ;;
  mobile)  DEFAULT_VIEWPORT="390 844";  SUFFIX="-mobile" ;;
  *)
    echo "unknown layout '$LAYOUT' (use desktop|tablet|mobile)" >&2
    exit 2
    ;;
esac
VIEWPORT=${RAFT_DEMO_VIEWPORT:-$DEFAULT_VIEWPORT}

STATE=${RAFT_DEMO_STATE:-}
SERVICE=${RAFT_DEMO_SERVICE:-}
if [[ -z "$SERVICE" && -n "$STATE" && -f "$STATE" ]]; then
  SERVICE=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("service") or "")' "$STATE")
fi

if [[ "$LIST_SHOTS" -eq 1 ]]; then
  list_shot_catalog "$SERVICE"
  exit 0
fi

if [[ -z "$OUT" ]]; then
  echo "$USAGE" >&2
  exit 1
fi

SHOTS_CSV=${SHOTS_CSV// /}
if [[ -z "$SHOTS_CSV" ]]; then
  echo "No shots selected. Pass --shots name,name or set RAFT_SHOTS." >&2
  echo "Built-ins: $(builtin_shot_names)" >&2
  echo "Agents: choose only surfaces changed by this PR (e.g. --shots status)." >&2
  echo "List catalog: scripts/serve_demo/screenshots.sh --list-shots" >&2
  exit 1
fi

THEMES=${THEMES_RAW//,/ }
for theme in $THEMES; do
  if [[ "$theme" != "light" && "$theme" != "dark" ]]; then
    echo "unknown theme '$theme' (use light or dark)" >&2
    exit 1
  fi
done

BASE=${RAFT_DEMO_URL:-http://127.0.0.1:${RAFT_DEMO_PORT:-8821}}

_RUNTIME_FALLBACK=/tmp/raft-ab-runtime
if [[ -z "${XDG_RUNTIME_DIR:-}" || ! -d "${XDG_RUNTIME_DIR}" || ! -w "${XDG_RUNTIME_DIR}" ]]; then
  export XDG_RUNTIME_DIR=$_RUNTIME_FALLBACK
fi
mkdir -p "$OUT" "$XDG_RUNTIME_DIR"

ensure_agent_browser() {
  if [[ -z "${NVM_DIR:-}" ]]; then
    export NVM_DIR="$HOME/.nvm"
  fi
  if [[ -s "$NVM_DIR/nvm.sh" ]]; then
    # shellcheck disable=SC1091
    . "$NVM_DIR/nvm.sh"
    nvm use 24 >/dev/null 2>&1 || true
  fi
  local current
  current=$(command -v agent-browser 2>/dev/null || true)
  if [[ -n "$current" && "$current" != /mnt/c/* ]] && command -v node >/dev/null 2>&1; then
    return 0
  fi
  local bin
  for bin in "$HOME"/.nvm/versions/node/v*/bin; do
    if [[ -x "$bin/agent-browser" && -x "$bin/node" ]]; then
      export PATH="$bin:$PATH"
      return 0
    fi
  done
  echo "agent-browser not found; install: npm i -g agent-browser && agent-browser install" >&2
  echo "Or: source ~/.nvm/nvm.sh && nvm use 24" >&2
  echo "On WSL, use the Linux nvm binary — Windows npm's agent-browser cannot run without node." >&2
  exit 1
}

ensure_agent_browser

curl -fsS "$BASE/api/status" >/dev/null || {
  echo "Demo serve not reachable at $BASE — start it with: scripts/serve_demo/demo.sh up --root ." >&2
  echo "Or: RAFT_DATA_HOME=/tmp/raft-demo/home uv run python scripts/serve_demo/serve.py --port 8821" >&2
  exit 1
}
curl -fsS "$BASE/" >/dev/null || {
  echo "SPA not reachable at $BASE — bake with: cd src/spa && npm run build" >&2
  exit 1
}

if [[ -z "$SERVICE" ]]; then
  SERVICE=$(curl -fsS "$BASE/api/status" | python3 -c \
    "import json,sys; print(next(a['service'] for a in json.load(sys.stdin)['apps'] if str(a.get('name','')).endswith('demo-api')))")
fi

declare -A BUILTIN_PATHS=(
  [status]=/
  [dashboard]=/
  [add-service]=/add-service
  [deploy]=/deploy
  [events]=/events
  [inbox]=/inbox
  [settings]=/settings
  [settings-storage]=/settings#settings-storage
  [settings-updates]=/settings#settings-updates
  [notifications]=/settings/notifications
  [alerts]=/settings/alerts
  [firewall]=/settings/edge-access
  [rbac]=/settings/rbac
  [service]="/service/$SERVICE"
)

declare -A EXTRA_PATHS=()
if [[ -n "$EXTRA_CSV" ]]; then
  IFS=',' read -r -a extra_items <<<"$EXTRA_CSV"
  for item in "${extra_items[@]}"; do
    [[ -z "$item" ]] && continue
    name=${item%%:*}
    path=${item#*:}
    if [[ -z "$name" || "$name" == "$path" || -z "$path" ]]; then
      echo "invalid --extra / RAFT_EXTRA_SHOTS entry: $item (want name:/path)" >&2
      exit 1
    fi
    EXTRA_PATHS[$name]=$path
  done
fi

path_for_shot() {
  local name=$1
  if [[ -n "${EXTRA_PATHS[$name]:-}" ]]; then
    echo "${EXTRA_PATHS[$name]}"
    return 0
  fi
  if [[ -n "${BUILTIN_PATHS[$name]:-}" ]]; then
    echo "${BUILTIN_PATHS[$name]}"
    return 0
  fi
  return 1
}

IFS=',' read -r -a SHOT_NAMES <<<"$SHOTS_CSV"
ROUTES=()
for name in "${SHOT_NAMES[@]}"; do
  [[ -z "$name" ]] && continue
  if [[ "$name" == "service" && -z "$SERVICE" ]]; then
    echo "shot service needs RAFT_DEMO_SERVICE or demo state service" >&2
    exit 1
  fi
  path=$(path_for_shot "$name") || {
    echo "unknown shot: $name" >&2
    echo "Built-ins: $(builtin_shot_names)" >&2
    echo "Or pass --extra name:/path (list: screenshots.sh --list-shots)" >&2
    exit 1
  }
  ROUTES+=("$name:$path")
done

if [[ "$ROUTES" == "" ]]; then
  echo "No shots selected." >&2
  exit 1
fi

if [[ -n "${AGENT_BROWSER_SESSION:-}" ]]; then
  SESSION=$AGENT_BROWSER_SESSION
else
  SESSION=$(agent-browser session id --scope worktree --prefix raft-pr 2>/dev/null || true)
fi
AB=(agent-browser)
if [[ -n "$SESSION" ]]; then
  AB=(agent-browser --session "$SESSION")
fi

ab() { "${AB[@]}" "$@"; }

# shellcheck disable=SC2086
ab set viewport $VIEWPORT >/dev/null

shot_path() {
  local name=$1
  if [[ -n "$LABEL" ]]; then
    echo "$OUT/${LABEL}-${name}.png"
  else
    echo "$OUT/${name}.png"
  fi
}

page_ready() {
  ab eval "(() => {
    if (document.readyState === 'loading' || !document.body) return false;
    const visible = (sel) => [...document.querySelectorAll(sel)].some((el) => el.getClientRects().length > 0);
    if (visible('.skeleton-root') || visible('.chart-loading')) return false;
    if (document.body.innerText.trim().length === 0) return false;
    const plots = [...document.querySelectorAll('.recharts-wrapper')].filter((el) => el.getClientRects().length > 0);
    if (plots.length && !plots.every((el) => el.querySelector('svg path, svg line, svg circle'))) return false;
    return true;
  })()" 2>/dev/null | grep -q true
}

wait_page() {
  ab wait --load domcontentloaded >/dev/null 2>&1 || true
  local i
  for i in $(seq 1 40); do
    if page_ready; then
      ab eval "window.scrollTo(0, 0)" >/dev/null 2>&1 || true
      return 0
    fi
    ab wait 250 >/dev/null
  done
  echo "page did not become ready" >&2
  ab snapshot -i >&2 || true
  exit 1
}

apply_theme() {
  local theme=$1
  ab eval "
    localStorage.setItem('raft-serve-theme', '$theme');
    document.documentElement.dataset.theme = '$theme';
    document.documentElement.style.colorScheme = '$theme';
  " >/dev/null 2>&1 || true
}

scroll_hash() {
  local path=$1
  local hash=${path#*#}
  if [[ "$hash" == "$path" || -z "$hash" ]]; then
    return 0
  fi
  ab eval "document.getElementById('$hash')?.scrollIntoView({block:'start'})" >/dev/null 2>&1 || true
  ab wait 200 >/dev/null
}

click_named() {
  local text=$1
  if ab find role button click --name "$text" >/dev/null 2>&1; then
    return 0
  fi
  if ab find text "$text" click >/dev/null 2>&1; then
    return 0
  fi
  echo "Could not click: $text" >&2
  ab snapshot -i >&2 || true
  exit 1
}

fill_visible() {
  local text=$1
  if ab fill '[role=dialog] input, [role=dialog] textarea' "$text" >/dev/null 2>&1; then
    return 0
  fi
  if ab fill 'input[type=text], textarea' "$text" >/dev/null 2>&1; then
    return 0
  fi
  echo "Could not fill a field with the requested text" >&2
  ab snapshot -i >&2 || true
  exit 1
}

run_steps() {
  local step kind value
  for step in "${STEPS[@]+"${STEPS[@]}"}"; do
    kind=${step%%:*}
    value=${step#*:}
    if [[ "$kind" == "click" ]]; then
      click_named "$value"
    else
      fill_visible "$value"
    fi
    ab wait 300 >/dev/null
  done
}

capture_named() {
  local name=$1
  local path=$2
  local dest
  dest=$(shot_path "$name")
  run_steps
  scroll_hash "$path"
  # Hash sections sit under sticky settings chrome; a viewport shot after
  # scroll shows the section. Full-page shots of long settings forms can
  # composite the sticky header over the section.
  if [[ "$path" == *#* ]]; then
    ab screenshot "$dest" >/dev/null
  else
    ab screenshot --full "$dest" >/dev/null
  fi
  echo "wrote $dest"
}

ab open "$BASE/" >/dev/null
for theme in $THEMES; do
  apply_theme "$theme"
  for route in "${ROUTES[@]}"; do
    name=${route%%:*}
    path=${route#*:}
    ab open "$BASE$path" >/dev/null
    apply_theme "$theme"
    wait_page
    capture_named "$name-$theme$SUFFIX" "$path"
  done
done

ls -1 "$OUT"
