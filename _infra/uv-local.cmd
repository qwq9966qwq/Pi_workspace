@echo off
setlocal EnableDelayedExpansion

set "INFRA_ROOT=%~dp0"
if "%INFRA_ROOT:~-1%"=="\" set "INFRA_ROOT=%INFRA_ROOT:~0,-1%"

rem --- Isolate uv runtime, shared cache, and default infra venv inside _infra ---
set "UV_CACHE_DIR=%INFRA_ROOT%\.uv-cache"
set "UV_PYTHON_INSTALL_DIR=%INFRA_ROOT%\.python-local"
set "UV_PROJECT=%INFRA_ROOT%"
set "UV_PROJECT_ENVIRONMENT=%INFRA_ROOT%\.venv"

rem --- Bridge local proxy (env first, fallback to Windows system proxy) ---
if not defined HTTP_PROXY if not defined HTTPS_PROXY (
    for /f "tokens=3" %%A in ('reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyEnable 2^>nul ^| findstr /i "ProxyEnable"') do set "_PROXY_EN=%%A"
    if "!_PROXY_EN!"=="0x1" (
        for /f "tokens=3" %%B in ('reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyServer 2^>nul ^| findstr /i "ProxyServer"') do set "_PROXY_SRV=%%B"
        if defined _PROXY_SRV (
            echo !_PROXY_SRV! | findstr /i "://" >nul
            if errorlevel 1 (
                set "HTTP_PROXY=http://!_PROXY_SRV!"
                set "HTTPS_PROXY=http://!_PROXY_SRV!"
            ) else (
                set "HTTP_PROXY=!_PROXY_SRV!"
                set "HTTPS_PROXY=!_PROXY_SRV!"
            )
        )
    )
)

if defined HTTP_PROXY set "http_proxy=%HTTP_PROXY%"
if defined HTTPS_PROXY set "https_proxy=%HTTPS_PROXY%"
if not defined NO_PROXY set "NO_PROXY=localhost,127.0.0.1,::1,*.local"
set "no_proxy=%NO_PROXY%"

uv %*
exit /b %errorlevel%
