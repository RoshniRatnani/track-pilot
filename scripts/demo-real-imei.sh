#!/usr/bin/env bash
# demo-real-imei.sh — End-to-end demo with any IMEI (real or simulated)
#
# Usage:
#   bash scripts/demo-real-imei.sh
#   bash scripts/demo-real-imei.sh --imei 867067040123456
#   IMEI=867067040123456 bash scripts/demo-real-imei.sh

set -euo pipefail

# ── Config ──────────────────────────────────────────────────────────────────
IMEI="${IMEI:-123456789012345}"
BASE_URL="${BASE_URL:-http://localhost:3000}"
SIMULATOR_DIR="$(cd "$(dirname "$0")/../simulator" && pwd)"

# Parse --imei flag
while [[ $# -gt 0 ]]; do
  case "$1" in
    --imei) IMEI="$2"; shift 2 ;;
    --base-url) BASE_URL="$2"; shift 2 ;;
    *) echo "Unknown arg: $1"; exit 1 ;;
  esac
done

# Validate IMEI is 15 digits
if ! [[ "$IMEI" =~ ^[0-9]{15}$ ]]; then
  echo "ERROR: IMEI must be exactly 15 digits. Got: '$IMEI'"
  exit 1
fi

# ── Helpers ──────────────────────────────────────────────────────────────────
BOLD='\033[1m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
CYAN='\033[0;36m'
RESET='\033[0m'

info()    { echo -e "${CYAN}[INFO]${RESET}  $*"; }
success() { echo -e "${GREEN}[OK]${RESET}    $*"; }
header()  { echo -e "\n${BOLD}$*${RESET}"; }

check_deps() {
  for cmd in node curl jq; do
    if ! command -v "$cmd" &>/dev/null; then
      echo "ERROR: '$cmd' is required but not found."
      exit 1
    fi
  done
  if [[ ! -f "$SIMULATOR_DIR/src/simulator.js" ]]; then
    echo "ERROR: Simulator not found at $SIMULATOR_DIR/src/simulator.js"
    exit 1
  fi
}

check_health() {
  info "Checking backend health at $BASE_URL/api/health ..."
  for i in {1..5}; do
    if curl -sf "$BASE_URL/api/health" | jq -e '.status == "ok"' &>/dev/null; then
      success "Backend is up."
      return 0
    fi
    echo "  Waiting... ($i/5)"
    sleep 2
  done
  echo "ERROR: Backend not reachable at $BASE_URL. Is 'docker compose up' running?"
  exit 1
}

poll_device() {
  local label="$1"
  local duration="$2"      # seconds to poll
  local interval=3
  local elapsed=0

  echo ""
  info "Polling device state for ${duration}s (scenario: ${label}) ..."
  while [[ $elapsed -lt $duration ]]; do
    local resp
    resp=$(curl -sf "$BASE_URL/api/devices/$IMEI" 2>/dev/null || true)
    if [[ -n "$resp" ]]; then
      local lat speed state last_seen
      lat=$(echo "$resp"       | jq -r '.last_lat // "n/a"')
      speed=$(echo "$resp"     | jq -r '.last_speed // "n/a"')
      state=$(echo "$resp"     | jq -r '.state // "n/a"')
      last_seen=$(echo "$resp" | jq -r '.last_seen // "n/a"')
      printf "  ${YELLOW}%-8s${RESET}  lat=%-12s  speed=%-6s km/h  state=%-8s  last_seen=%s\n" \
        "[${label}]" "$lat" "$speed" "$state" "$last_seen"
    else
      echo "  (device not yet registered)"
    fi
    sleep "$interval"
    elapsed=$((elapsed + interval))
  done
}

run_scenario() {
  local scenario="$1"
  local poll_duration="$2"

  header "=== Scenario: $scenario ==="
  info "Starting simulator (IMEI=$IMEI, scenario=$scenario) ..."

  # Run simulator in background
  node "$SIMULATOR_DIR/src/simulator.js" \
    --imei "$IMEI" \
    --scenario "$scenario" \
    --host "${TCP_HOST:-localhost}" \
    --port "${TCP_PORT:-5000}" &
  local SIM_PID=$!

  # Poll API while simulator runs
  poll_device "$scenario" "$poll_duration" || true

  # Wait for simulator to finish (or kill after poll window)
  if kill -0 "$SIM_PID" 2>/dev/null; then
    info "Stopping simulator process (PID $SIM_PID) ..."
    kill "$SIM_PID" 2>/dev/null || true
    wait "$SIM_PID" 2>/dev/null || true
  else
    wait "$SIM_PID" 2>/dev/null || true
  fi
  success "Scenario '$scenario' complete."
}

print_summary() {
  header "=== Summary ==="
  local device_resp history_resp total_points
  device_resp=$(curl -sf "$BASE_URL/api/devices/$IMEI" 2>/dev/null || echo "{}")
  history_resp=$(curl -sf "$BASE_URL/api/devices/$IMEI/history" 2>/dev/null || echo "[]")

  total_points=$(echo "$history_resp" | jq 'length')

  echo ""
  echo -e "  IMEI        : ${BOLD}$IMEI${RESET}"
  echo -e "  Final state : $(echo "$device_resp" | jq -r '.state // "unknown"')"
  echo -e "  Last lat    : $(echo "$device_resp" | jq -r '.last_lat // "n/a"')"
  echo -e "  Last lon    : $(echo "$device_resp" | jq -r '.last_lon // "n/a"')"
  echo -e "  Last speed  : $(echo "$device_resp" | jq -r '.last_speed // "n/a"') km/h"
  echo -e "  GPS points  : ${BOLD}$total_points${RESET} stored in DB"
  echo ""
  success "Demo complete. Open http://localhost:8080 to see the map."
}

# ── Main ─────────────────────────────────────────────────────────────────────
header "TrackPilot — Real IMEI Demo"
echo -e "  IMEI     : ${BOLD}$IMEI${RESET}"
echo -e "  Backend  : $BASE_URL"
echo -e "  Frontend : http://localhost:8080"
echo ""

check_deps
check_health

# Run scenarios in sequence with polling windows
run_scenario "moving" 30   # 30s poll — enough to see several GPS updates
run_scenario "idle"   15   # 15s poll
run_scenario "parked" 15   # 15s poll (mostly heartbeats)

print_summary
