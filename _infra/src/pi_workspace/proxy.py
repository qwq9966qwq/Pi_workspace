"""Local proxy detection and HTTPS connectivity probing for Pi_workspace."""

from __future__ import annotations

from dataclasses import asdict, dataclass
import os
import socket
import sys
import time
from urllib.parse import urlparse

import httpx

DEFAULT_PROBE_URLS: tuple[str, ...] = (
    "https://pypi.org/simple/",
    "https://github.com/",
)


@dataclass(frozen=True)
class ProxyStatus:
    http_proxy: str | None
    https_proxy: str | None
    no_proxy: str | None
    windows_proxy_enable: bool | None
    windows_proxy_server: str | None
    effective_proxy: str | None
    proxy_host: str | None
    proxy_port: int | None
    proxy_tcp_reachable: bool | None

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def read_windows_system_proxy() -> tuple[bool | None, str | None]:
    """Read Windows HKCU Internet Settings proxy configuration."""
    if sys.platform != "win32":
        return None, None
    try:
        import winreg

        key_path = r"Software\Microsoft\Windows\CurrentVersion\Internet Settings"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path) as key:
            enable_val, _ = winreg.QueryValueEx(key, "ProxyEnable")
            try:
                server_val, _ = winreg.QueryValueEx(key, "ProxyServer")
            except FileNotFoundError:
                server_val = None
        return bool(enable_val), str(server_val) if server_val else None
    except OSError:
        return None, None


def _normalize_proxy_url(raw: str | None) -> str | None:
    if not raw:
        return None
    text = raw.strip()
    if not text:
        return None
    if "://" not in text:
        return f"http://{text}"
    return text


def _tcp_reachable(host: str, port: int, timeout: float = 2.0) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def detect_proxy_status() -> ProxyStatus:
    """Inspect process env vars, Windows registry proxy, and TCP port reachability."""
    http_proxy = os.environ.get("HTTP_PROXY") or os.environ.get("http_proxy")
    https_proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    no_proxy = os.environ.get("NO_PROXY") or os.environ.get("no_proxy")
    win_enable, win_server = read_windows_system_proxy()

    effective = _normalize_proxy_url(https_proxy or http_proxy)
    if effective is None and win_enable and win_server:
        effective = _normalize_proxy_url(win_server)

    proxy_host: str | None = None
    proxy_port: int | None = None
    reachable: bool | None = None

    if effective:
        parsed = urlparse(effective)
        proxy_host = parsed.hostname
        proxy_port = parsed.port
        if proxy_host and proxy_port:
            reachable = _tcp_reachable(proxy_host, proxy_port)

    return ProxyStatus(
        http_proxy=http_proxy,
        https_proxy=https_proxy,
        no_proxy=no_proxy,
        windows_proxy_enable=win_enable,
        windows_proxy_server=win_server,
        effective_proxy=effective,
        proxy_host=proxy_host,
        proxy_port=proxy_port,
        proxy_tcp_reachable=reachable,
    )


def probe_https_endpoints(
    urls: tuple[str, ...] = DEFAULT_PROBE_URLS,
    timeout: float = 15.0,
    retries: int = 3,
) -> dict[str, dict[str, object]]:
    """Send HTTPS HEAD requests via httpx (trust_env=True respects local proxy)."""
    results: dict[str, dict[str, object]] = {}
    with httpx.Client(trust_env=True, follow_redirects=True, timeout=timeout) as client:
        for url in urls:
            last_error: Exception | None = None
            for attempt in range(1, retries + 1):
                try:
                    response = client.head(url)
                    results[url] = {
                        "status_code": response.status_code,
                        "http_version": response.http_version,
                        "final_url": str(response.url),
                        "attempts": attempt,
                        "ok": 200 <= response.status_code < 400,
                    }
                    last_error = None
                    break
                except httpx.HTTPError as exc:
                    last_error = exc
                    if attempt < retries:
                        time.sleep(0.5 * attempt)
            if last_error is not None:
                raise last_error
    return results
