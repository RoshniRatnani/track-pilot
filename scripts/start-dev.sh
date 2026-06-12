#!/bin/bash
# Quick local dev start script (requires postgres running locally)

set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "==> Running DB migrations..."
cd "$ROOT/backend"
[ ! -f .env ] && cp .env.example .env
npm run migrate

echo "==> Starting backend..."
npm run dev &
BACKEND_PID=$!

echo "==> Starting frontend..."
cd "$ROOT/frontend"
[ ! -f .env ] && cp .env.example .env
npm run dev &
FRONTEND_PID=$!

echo ""
echo "TrackPilot running:"
echo "  Dashboard : http://localhost:5173"
echo "  API       : http://localhost:3000/api"
echo "  TCP port  : 5000"
echo ""
echo "Press Ctrl+C to stop."

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" INT TERM
wait
