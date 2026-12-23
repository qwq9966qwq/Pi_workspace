"""Standalone CLI check for local proxy bridging and HTTPS reachability."""

from __future__ import annotations

import json
import sys

from pi_workspace.proxy import detect_proxy_status, probe_https_endpoints


def main() -> int:
    status = detect_proxy_status()
    probes = probe_https_endpoints()
    payload = {
        "proxy_status": status.to_dict(),
        "https_probes": probes,
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))

    if status.effective_proxy and not status.proxy_tcp_reachable:
        print("FAIL: Configured local proxy port is not reachable.", file=sys.stderr)
        return 1

    if not all(item["ok"] for item in probes.values()):
        print("FAIL: One or more HTTPS probes failed.", file=sys.stderr)
        return 1

    print("PROXY_CHECK_PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
