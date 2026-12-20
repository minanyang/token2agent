#!/bin/sh
# Open the traffic viewer (ooo view) over the daily store. The store lives on the always-on machine that saves it
# (scripts/traffic-daily.sh), so this starts the viewer there on 127.0.0.1 and tunnels it to http://localhost:8768/
# here, until Ctrl-C. On that machine itself: scripts/traffic-view.sh --here. Host: TRAFFIC_HOST (default: mini).
# Search Console is included when ~/.config/ooo/gsc-sa.json (or GSC_SERVICE_ACCOUNT_JSON) is there.
# Usage: scripts/traffic-view.sh [--here]
set -eu
PORT=8768
if [ "${1:-}" = --here ]; then
  cd "$(dirname "$0")/.."
  GSC_SERVICE_ACCOUNT_JSON=${GSC_SERVICE_ACCOUNT_JSON:-$HOME/.config/ooo/gsc-sa.json} \
    exec node tools/ooo/cli.ts view --store reports/analytics/daily --port "$PORT"
fi
echo "Opening http://localhost:$PORT/ in a moment; Ctrl-C stops the viewer."
(sleep 3 && open "http://localhost:$PORT/") &
exec ssh -t -o ControlPath=none -L "$PORT:127.0.0.1:$PORT" "${TRAFFIC_HOST:-mini}" "zsh -lc 'cd ~/Repos/token2agent && scripts/traffic-view.sh --here'"
