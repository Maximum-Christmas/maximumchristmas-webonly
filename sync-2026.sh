#!/bin/sh
# Copy the 2026 game (Silent Night) from its repo onto the site root.
# Usage: ./sync-2026.sh [path-to-maxxmas-2026]   (default: ../maxxmas-2026)
set -e
SRC="${1:-../maxxmas-2026}"
cd "$(dirname "$0")"
for f in index.html style.css game.js creatures.js powers.js gifts.js aerodrome.js sound.js underglobe.js levels.json; do
  cp "$SRC/$f" "./$f"
done
echo "Synced from $SRC @ $(git -C "$SRC" rev-parse --short HEAD)"
