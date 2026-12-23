#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if command -v cygpath >/dev/null 2>&1; then
  INFRA_WIN="$(cygpath -w "$SCRIPT_DIR")"
else
  INFRA_WIN="$SCRIPT_DIR"
fi

# Isolate uv runtime, shared cache, and default infra venv inside _infra
export UV_CACHE_DIR="${INFRA_WIN}\\.uv-cache"
export UV_PYTHON_INSTALL_DIR="${INFRA_WIN}\\.python-local"
export UV_PROJECT="${INFRA_WIN}"
export UV_PROJECT_ENVIRONMENT="${INFRA_WIN}\\.venv"

# Bridge local proxy (prefer existing env; fallback to Windows registry system proxy)
if [[ -z "${HTTP_PROXY:-}" && -z "${HTTPS_PROXY:-}" && -z "${http_proxy:-}" && -z "${https_proxy:-}" ]]; then
  if command -v reg.exe >/dev/null 2>&1; then
    PROXY_EN="$(MSYS2_ARG_CONV_EXCL="*" reg.exe query 'HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings' /v ProxyEnable 2>/dev/null | awk '/ProxyEnable/{print $3}' | tr -d '\r' || true)"
    if [[ "$PROXY_EN" == "0x1" ]]; then
      PROXY_SRV="$(MSYS2_ARG_CONV_EXCL="*" reg.exe query 'HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings' /v ProxyServer 2>/dev/null | awk '/ProxyServer/{print $3}' | tr -d '\r' || true)"
      if [[ -n "$PROXY_SRV" ]]; then
        if [[ "$PROXY_SRV" != *"://"* ]]; then
          PROXY_SRV="http://${PROXY_SRV}"
        fi
        export HTTP_PROXY="$PROXY_SRV"
        export HTTPS_PROXY="$PROXY_SRV"
      fi
    fi
  fi
fi

# Mirror uppercase and lowercase proxy env vars for full tool compatibility
if [[ -n "${HTTP_PROXY:-}" && -z "${http_proxy:-}" ]]; then export http_proxy="$HTTP_PROXY"; fi
if [[ -n "${HTTPS_PROXY:-}" && -z "${https_proxy:-}" ]]; then export https_proxy="$HTTPS_PROXY"; fi
if [[ -n "${http_proxy:-}" && -z "${HTTP_PROXY:-}" ]]; then export HTTP_PROXY="$http_proxy"; fi
if [[ -n "${https_proxy:-}" && -z "${HTTPS_PROXY:-}" ]]; then export HTTPS_PROXY="$https_proxy"; fi

export NO_PROXY="${NO_PROXY:-localhost,127.0.0.1,::1,*.local}"
export no_proxy="${no_proxy:-$NO_PROXY}"

exec uv "$@"
