#!/usr/bin/env bash
set -euo pipefail

# Run with sudo on Raspberry Pi OS Bookworm (NetworkManager).
# Usage: sudo ./setup-hotspot.sh "your-setup-password"
PASSWORD="${1:?Usage: sudo ./setup-hotspot.sh <8-or-more-character-password>}"
if [ "${#PASSWORD}" -lt 8 ] || [ "${#PASSWORD}" -gt 63 ]; then
  echo "The hotspot password must contain 8 to 63 characters." >&2
  exit 1
fi

CONNECTION="AgriGuard-Setup"
nmcli connection delete "$CONNECTION" 2>/dev/null || true
nmcli device wifi hotspot ifname wlan0 con-name "$CONNECTION" ssid "$CONNECTION" password "$PASSWORD"
nmcli connection modify "$CONNECTION" \
  connection.autoconnect yes \
  connection.autoconnect-priority -50 \
  ipv4.method shared \
  ipv4.addresses 10.42.0.1/24 \
  ipv6.method disabled
nmcli connection down "$CONNECTION" || true
nmcli connection up "$CONNECTION"

echo "Hotspot '$CONNECTION' is ready at http://10.42.0.1:5000."
