#!/bin/sh
# Save each complete UTC day of Cloudflare traffic in reports/analytics/daily/ (git-ignored), so the history outlives
# Cloudflare's ~30 days and every day stays exact: Cloudflare keeps full detail for only about a week.
# Run daily on an always-on machine; --install adds a launchd job (09:30 local time), --uninstall removes it.
# Reads the token from CLOUDFLARE_API_TOKEN or ~/.config/ooo/cf-analytics-token (Analytics Read only).
# Usage: scripts/traffic-daily.sh [--install | --uninstall]
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
LABEL=com.token2agent.traffic-daily
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/token2agent-traffic.log"

case "${1:-}" in
--install | --uninstall)
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  [ "$1" = --uninstall ] && { echo "uninstalled"; exit 0; }
  mkdir -p "$(dirname "$PLIST")"
  cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$REPO/scripts/traffic-daily.sh</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$(command -v node)"):/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>30</integer></dict>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST
  plutil -lint -s "$PLIST"
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
  echo "installed $LABEL for $REPO; log: $LOG"
  exit 0
  ;;
esac

cd "$REPO"
echo "== $(date -u +%Y-%m-%dT%H:%M:%SZ)"
# Keep the vendored tool current; this checkout is only read. A failed pull still saves the day with the tool as is.
git pull -q --ff-only || echo "git pull failed; using the checked-out tool"
CLOUDFLARE_API_TOKEN=${CLOUDFLARE_API_TOKEN:-$(cat "$HOME/.config/ooo/cf-analytics-token")} \
  node tools/ooo/cli.ts traffic 7 --store reports/analytics/daily --from-store
