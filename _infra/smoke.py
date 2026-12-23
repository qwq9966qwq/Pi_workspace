"""End-to-end smoke test for Pi_workspace Python + uv + proxy workflow."""

from __future__ import annotations

from importlib.metadata import version as pkg_version
import json
from pathlib import Path
import sys
import sysconfig
import tomllib

from pi_workspace.proxy import detect_proxy_status, probe_https_endpoints


def main() -> int:
    root = Path(__file__).resolve().parent
    prefix = Path(sys.prefix).resolve()
    base_prefix = Path(sys.base_prefix).resolve()
    purelib = Path(sysconfig.get_path("purelib")).resolve()

    expected_venv = (root / ".venv").resolve()
    expected_python_dir = (root / ".python-local").resolve()

    assert prefix == expected_venv, f"sys.prefix mismatch: {prefix} != {expected_venv}"
    assert base_prefix != prefix, "sys.base_prefix should differ from venv sys.prefix"
    assert purelib.is_relative_to(expected_venv), f"purelib not in .venv: {purelib}"
    assert base_prefix.is_relative_to(expected_python_dir), (
        f"base_prefix not in .python-local: {base_prefix}"
    )
    assert (base_prefix / "python.exe").is_file(), f"Missing python.exe in {base_prefix}"

    with (root / "uv.lock").open("rb") as lock_file:
        lock_data = tomllib.load(lock_file)
    locked_versions = {p["name"]: p["version"] for p in lock_data["package"]}

    verified_packages: dict[str, str] = {}
    for name in ("httpx", "pytest"):
        if name in locked_versions:
            actual = pkg_version(name)
            assert actual == locked_versions[name], (
                f"Version mismatch for {name}: installed={actual}, lock={locked_versions[name]}"
            )
            verified_packages[name] = actual

    proxy_status = detect_proxy_status()
    assert proxy_status.effective_proxy is not None, "Expected an active local proxy bridge"
    assert proxy_status.proxy_tcp_reachable is True, (
        f"Local proxy {proxy_status.effective_proxy} is not TCP reachable"
    )
    https_probes = probe_https_endpoints()
    assert all(item["ok"] for item in https_probes.values()), f"HTTPS probe failed: {https_probes}"

    checks_dir = root / "checks"
    checks_dir.mkdir(parents=True, exist_ok=True)
    report_path = checks_dir / "workflow-smoke.json"

    report = {
        "status": "PASS",
        "workspace_root": str(root.parent),
        "infra_root": str(root),
        "python_version": sys.version.split()[0],
        "python_executable": sys.executable,
        "sys_prefix": str(prefix),
        "sys_base_prefix": str(base_prefix),
        "verified_packages": verified_packages,
        "proxy_status": proxy_status.to_dict(),
        "https_probes": https_probes,
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Round-trip verification
    roundtrip = json.loads(report_path.read_text(encoding="utf-8"))
    assert roundtrip["status"] == "PASS"
    assert roundtrip["verified_packages"] == verified_packages

    print(json.dumps(roundtrip, ensure_ascii=False, indent=2))
    print(f"PASS -> {report_path} ({report_path.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
