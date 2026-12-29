#!/usr/bin/env bash
# Alternative: run on a laptop/PC with USB debugging enabled on the phone.
# Serves the app on your laptop and forwards it to the phone's Chrome as localhost.
set -e
DIR="$(cd "$(dirname "$0")/.." && pwd)"
adb reverse tcp:8080 tcp:8080
echo "On the phone open Chrome and go to: http://localhost:8080"
cd "$DIR" && exec python3 -m http.server 8080 --bind 127.0.0.1
