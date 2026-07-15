#!/usr/bin/env bash
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo"

nohup npm run dev:unix > dev.log 2> dev-error.log &
disown

echo "Nucleus is starting in the background."
echo "Logs: $repo/dev.log"
echo "You can close this terminal - the servers will keep running."
echo "Run scripts/stop-dev.sh to stop them."
