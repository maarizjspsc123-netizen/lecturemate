#!/data/data/com.termux/files/usr/bin/bash
# Run INSIDE Termux on the phone. Serves LectureMate on http://localhost:8080
# (localhost is treated as a secure origin by Chrome, so mic + install work
#  without HTTPS and nothing is published on the internet.)
set -e
APP_DIR="$HOME/lecturemate"
if [ ! -f "$APP_DIR/index.html" ]; then
  echo "Project not found at $APP_DIR. Unzip lecturemate.zip there first (see README.md)."; exit 1
fi
termux-wake-lock 2>/dev/null || true
cd "$APP_DIR"
echo "LectureMate running at http://localhost:8080  (Ctrl+C to stop)"
exec python3 -m http.server 8080 --bind 127.0.0.1
