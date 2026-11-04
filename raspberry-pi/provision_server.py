#!/usr/bin/env python3
"""Small, dependency-free Wi-Fi provisioning API for Raspberry Pi OS.

The mobile app sends credentials while connected to the Pi's
AgriGuard-Setup hotspot. NetworkManager then changes wlan0 to the selected
network after the HTTP response has been sent.
"""

from __future__ import annotations

import json
import os
import secrets
import subprocess
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

HOST = os.environ.get("AGRIGUARD_PROVISION_HOST", "0.0.0.0")
PORT = int(os.environ.get("AGRIGUARD_PROVISION_PORT", "5000"))
SETUP_TOKEN = os.environ.get("AGRIGUARD_SETUP_TOKEN", "")
SETUP_CONNECTION = os.environ.get("AGRIGUARD_SETUP_CONNECTION", "AgriGuard-Setup")


def run_command(command: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(command, capture_output=True, text=True, check=False)


def current_wifi() -> tuple[bool, str | None]:
    """Return the active Wi-Fi connection reported by NetworkManager."""
    result = run_command(["nmcli", "-t", "-f", "TYPE,STATE,CONNECTION", "device"])
    if result.returncode != 0:
        return False, None

    for row in result.stdout.splitlines():
        parts = row.split(":", 2)
        if len(parts) == 3 and parts[0] == "wifi" and parts[1] == "connected":
            connection_name = parts[2] or None
            # Being attached to the Pi's own setup hotspot is not the same as
            # successfully joining the farmer's Wi-Fi network.
            return connection_name != SETUP_CONNECTION, connection_name
    return False, None


def wlan_address() -> str | None:
    result = run_command(["ip", "-4", "-o", "addr", "show", "dev", "wlan0"])
    if result.returncode != 0:
        return None
    for row in result.stdout.splitlines():
        columns = row.split()
        if len(columns) >= 4 and columns[2] == "inet":
            return columns[3].split("/", 1)[0]
    return None


def connect_wifi(ssid: str, password: str) -> None:
    """Switch wlan0 after the caller has received the accepted response."""
    # A short pause lets the phone receive the HTTP response before wlan0 leaves
    # the setup hotspot.
    time.sleep(1)
    command = ["nmcli", "device", "wifi", "connect", ssid, "ifname", "wlan0"]
    if password:
        command.extend(["password", password])

    result = run_command(command)
    if result.returncode != 0:
        # Never log the password. The NetworkManager error is useful for local
        # diagnosis (bad SSID, password, signal, or missing adapter).
        print(f"Wi-Fi connection failed for {ssid!r}: {result.stderr.strip()}", flush=True)


class ProvisionHandler(BaseHTTPRequestHandler):
    server_version = "AgriGuardProvision/1.0"

    def log_message(self, format: str, *args: object) -> None:
        print(f"{self.address_string()} - {format % args}", flush=True)

    def send_json(self, status: HTTPStatus, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Setup-Token")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def is_authorized(self) -> bool:
        # Refuse to start without a token, rather than accidentally exposing a
        # credential-changing endpoint on the Pi's network.
        supplied = self.headers.get("X-Setup-Token", "")
        return bool(SETUP_TOKEN) and secrets.compare_digest(supplied, SETUP_TOKEN)

    def parse_json_body(self) -> dict[str, Any] | None:
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid Content-Length"})
            return None
        if content_length <= 0 or content_length > 4096:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid request body"})
            return None
        try:
            value = json.loads(self.rfile.read(content_length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Body must be valid JSON"})
            return None
        if not isinstance(value, dict):
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Body must be an object"})
            return None
        return value

    def do_OPTIONS(self) -> None:  # noqa: N802 - required by BaseHTTPRequestHandler
        self.send_json(HTTPStatus.NO_CONTENT, {})

    def do_GET(self) -> None:  # noqa: N802 - required by BaseHTTPRequestHandler
        if self.path != "/health":
            self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
            return
        if not self.is_authorized():
            self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
            return

        connected, ssid = current_wifi()
        self.send_json(
            HTTPStatus.OK,
            {
                "success": True,
                "wifi_connected": connected,
                "ssid": ssid,
                "ip_address": wlan_address(),
            },
        )

    def do_POST(self) -> None:  # noqa: N802 - required by BaseHTTPRequestHandler
        if self.path != "/connect":
            self.send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
            return
        if not self.is_authorized():
            self.send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
            return

        body = self.parse_json_body()
        if body is None:
            return
        ssid = body.get("ssid")
        password = body.get("password", "")
        if not isinstance(ssid, str) or not 1 <= len(ssid.strip()) <= 32:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Wi-Fi name must be 1–32 characters"})
            return
        if not isinstance(password, str) or len(password) > 63:
            self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid Wi-Fi password"})
            return

        threading.Thread(
            target=connect_wifi,
            args=(ssid.strip(), password),
            daemon=True,
        ).start()
        self.send_json(
            HTTPStatus.ACCEPTED,
            {
                "success": True,
                "accepted": True,
                "message": "Wi-Fi details received. Raspberry Pi is joining the network.",
            },
        )


def main() -> None:
    if not SETUP_TOKEN:
        raise SystemExit("AGRIGUARD_SETUP_TOKEN must be set before starting the server.")
    print(f"AgriGuard provisioning server listening on {HOST}:{PORT}", flush=True)
    ThreadingHTTPServer((HOST, PORT), ProvisionHandler).serve_forever()


if __name__ == "__main__":
    main()
