#!/bin/sh
# Run via cron. No server process, dependencies or new ports.
set -eu
log=${1:-/var/log/exampass-download-count.log}
dir=${2:-/var/www/exampass}
# Refuse to reset the counter when the source log is accidentally missing.
[ -f "$log" ] && [ -f "$dir/index.html" ] || exit 1
tmp=$(mktemp "$dir/.downloads.XXXXXX")
trap 'rm -f "$tmp"' EXIT HUP INT TERM
awk '$0 == "1" {n++} END {print n+0}' "$log" > "$tmp"
chmod 644 "$tmp"
mv -f "$tmp" "$dir/downloads.txt"
