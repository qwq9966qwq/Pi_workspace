"""Pytest suite verifying Pi_workspace isolation, lockfile integrity, and proxy bridge."""

from __future__ import annotations

from importlib.metadata import version as pkg_version
import json
from pathlib import Path
import sys
import sysconfig
import tomllib

from pi_workspace.proxy import detect_proxy_status, probe_https_endpoints

ROOT = Path(__file__).resolve().parent.parent


def test_python_and_venv_are_isolated_inside_workspace() -> None:
    prefix = Path(sys.prefix).resolve()
    base_prefix = Path(sys.base_prefix).resolve()
    purelib = Path(sysconfig.get_path("purelib")).resolve()

    assert prefix == (ROOT / ".venv").resolve()
    assert base_prefix.is_relative_to((ROOT / ".python-local").resolve())
    assert purelib.is_relative_to((ROOT / ".venv").resolve())
    assert "anconda" not in str(prefix).lower()
    assert "dsh_workspace" not in str(base_prefix).lower()


def test_locked_dependencies_match_installed_versions() -> None:
    lock_path = ROOT / "uv.lock"
    assert lock_path.is_file()
    with lock_path.open("rb") as f:
        lock_data = tomllib.load(f)
    locked = {pkg["name"]: pkg["version"] for pkg in lock_data["package"]}

    for name in ("httpx", "pytest", "pi-workspace"):
        assert name in locked, f"{name} missing from uv.lock"
        assert pkg_version(name) == locked[name]


def test_local_proxy_bridge_is_detected_and_reachable() -> None:
    status = detect_proxy_status()
    assert status.effective_proxy is not None
    assert status.http_proxy is not None or status.https_proxy is not None
    assert status.proxy_tcp_reachable is True


def test_https_download_probe_succeeds_through_proxy() -> None:
    probes = probe_https_endpoints()
    for url, result in probes.items():
        assert result["ok"] is True, f"Probe failed for {url}: {result}"
        assert result["status_code"] == 200


def test_infra_checks_directory_roundtrip(tmp_path: Path) -> None:
    checks_dir = ROOT / "checks"
    checks_dir.mkdir(parents=True, exist_ok=True)
    probe_file = checks_dir / "pytest-roundtrip.json"
    payload = {"workspace": "Pi_workspace", "ok": True, "tmp": str(tmp_path)}
    probe_file.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    loaded = json.loads(probe_file.read_text(encoding="utf-8"))
    assert loaded == payload


def test_workspace_top_level_layout() -> None:
    ws_root = ROOT.parent
    assert (ws_root / "AGENTS.md").is_file()
    assert (ws_root / "pi-ws.cmd").is_file()
    assert (ROOT / "pi-ws-menu.mjs").is_file()
    assert (ws_root / "Daily").is_dir()
    assert (ws_root / "Daily" / "AGENTS.md").is_file()
    assert (ws_root / "projects").is_dir()
    assert (ws_root / "projects" / "_template").is_dir()


def test_pi_ws_menu_data_dump() -> None:
    import subprocess

    proc = subprocess.run(
        ["node", str(ROOT / "pi-ws-menu.mjs"), "--dump-json"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=15,
        check=True,
    )
    data = json.loads(proc.stdout)
    assert data["piCliExists"] is True
    tags = [item["tag"] for item in data["folders"]]
    assert "Daily" in tags
    assert "Root" in tags
    assert "+ Project" in tags
    assert "+ Clone" in tags
    assert isinstance(data["sessions"], list)
    assert data["filteredCount"] >= 4
