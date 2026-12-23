@echo off
setlocal EnableDelayedExpansion

set "WS_ROOT=%~dp0"
if "%WS_ROOT:~-1%"=="\" set "WS_ROOT=%WS_ROOT:~0,-1%"
set "INFRA_DIR=%WS_ROOT%\_infra"
set "DAILY_DIR=%WS_ROOT%\Daily"
set "PROJECTS_DIR=%WS_ROOT%\projects"

rem --- Shared uv cache & managed Python (keep .venv isolated per project) ---
set "UV_CACHE_DIR=%INFRA_DIR%\.uv-cache"
set "UV_PYTHON_INSTALL_DIR=%INFRA_DIR%\.python-local"
set "UV_PROJECT="
set "UV_PROJECT_ENVIRONMENT="

rem --- Bridge local proxy (env first, fallback to Windows system proxy) ---
if not defined HTTP_PROXY if not defined HTTPS_PROXY if not defined http_proxy if not defined https_proxy (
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

if defined HTTP_PROXY if not defined http_proxy set "http_proxy=%HTTP_PROXY%"
if defined HTTPS_PROXY if not defined https_proxy set "https_proxy=%HTTPS_PROXY%"
if defined http_proxy if not defined HTTP_PROXY set "HTTP_PROXY=%http_proxy%"
if defined https_proxy if not defined HTTPS_PROXY set "HTTPS_PROXY=%https_proxy%"
if not defined NO_PROXY set "NO_PROXY=localhost,127.0.0.1,::1,*.local"
if not defined no_proxy set "no_proxy=%NO_PROXY%"

set "CMD=%~1"
if "%CMD%"=="" goto :cmd_menu
if /i "%CMD%"=="go" goto :cmd_menu
if /i "%CMD%"=="menu" goto :cmd_menu
if /i "%CMD%"=="help" goto :cmd_help
if /i "%CMD%"=="-h" goto :cmd_help
if /i "%CMD%"=="--help" goto :cmd_help
if /i "%CMD%"=="root" goto :cmd_root_shift
if /i "%CMD%"=="daily" goto :cmd_daily
if /i "%CMD%"=="new" goto :cmd_new
if /i "%CMD%"=="open" goto :cmd_open
if /i "%CMD%"=="clone" goto :cmd_clone
if /i "%CMD%"=="list" goto :cmd_list
if /i "%CMD%"=="ls" goto :cmd_list
if /i "%CMD%"=="check" goto :cmd_check

rem --- Fallback: if first arg starts with '-', pass all args to pi in root ---
set "_FIRST_CHAR=%CMD:~0,1%"
if "%_FIRST_CHAR%"=="-" goto :cmd_root

echo [pi-ws] Unknown command: %CMD%
echo.
goto :cmd_help_err

:cmd_menu
node "%INFRA_DIR%\pi-ws-menu.mjs" --launch
exit /b %errorlevel%

:cmd_root
cd /d "%WS_ROOT%"
pi %*
exit /b %errorlevel%

:cmd_root_shift
shift
call :collect_args %1 %2 %3 %4 %5 %6 %7 %8 %9
cd /d "%WS_ROOT%"
pi%EXTRA_ARGS%
exit /b %errorlevel%

:cmd_daily
if not exist "%DAILY_DIR%" mkdir "%DAILY_DIR%"
shift
call :collect_args %1 %2 %3 %4 %5 %6 %7 %8 %9
cd /d "%DAILY_DIR%"
echo [pi-ws] Launching Pi in Daily: %DAILY_DIR%
pi%EXTRA_ARGS%
exit /b %errorlevel%

:cmd_new
set "PROJ_NAME=%~2"
if "%PROJ_NAME%"=="" (
    echo [pi-ws] Error: Missing project name.
    echo Usage: pi-ws new ^<project-name^> [pi-args...]
    exit /b 1
)
if /i "%PROJ_NAME%"=="_template" (
    echo [pi-ws] Error: "_template" is reserved.
    exit /b 1
)
echo %PROJ_NAME% | findstr /r "[\\/:*?\"<>|]" >nul
if not errorlevel 1 (
    echo [pi-ws] Error: Invalid characters in project name: %PROJ_NAME%
    exit /b 1
)
set "TARGET_DIR=%PROJECTS_DIR%\%PROJ_NAME%"
if exist "%TARGET_DIR%" (
    echo [pi-ws] Project already exists, opening: %TARGET_DIR%
) else (
    mkdir "%TARGET_DIR%"
    if exist "%PROJECTS_DIR%\_template" (
        xcopy "%PROJECTS_DIR%\_template\*" "%TARGET_DIR%\" /E /I /Y /Q /H >nul
    )
    echo [pi-ws] Created project: %TARGET_DIR%
)
shift
shift
call :collect_args %1 %2 %3 %4 %5 %6 %7 %8 %9
cd /d "%TARGET_DIR%"
pi%EXTRA_ARGS%
exit /b %errorlevel%

:cmd_open
set "PROJ_NAME=%~2"
if "%PROJ_NAME%"=="" (
    echo [pi-ws] Error: Missing project name.
    echo Usage: pi-ws open ^<project-name^> [pi-args...]
    exit /b 1
)
set "TARGET_DIR=%PROJECTS_DIR%\%PROJ_NAME%"
if not exist "%TARGET_DIR%" (
    echo [pi-ws] Project not found: %TARGET_DIR%
    echo Run "pi-ws list" to inspect projects or "pi-ws new %PROJ_NAME%" to create it.
    exit /b 1
)
shift
shift
call :collect_args %1 %2 %3 %4 %5 %6 %7 %8 %9
cd /d "%TARGET_DIR%"
echo [pi-ws] Launching Pi in project: %TARGET_DIR%
pi%EXTRA_ARGS%
exit /b %errorlevel%

:cmd_clone
set "GIT_URL=%~2"
if "%GIT_URL%"=="" (
    echo [pi-ws] Error: Missing git repository URL.
    echo Usage: pi-ws clone ^<git-url^> [project-name] [pi-args...]
    exit /b 1
)
set "ARG3=%~3"
set "CUSTOM_NAME="
if not "%ARG3%"=="" (
    set "_A3_FIRST=%ARG3:~0,1%"
    if not "!_A3_FIRST!"=="-" set "CUSTOM_NAME=%ARG3%"
)
if defined CUSTOM_NAME (
    set "PROJ_NAME=%CUSTOM_NAME%"
    shift
    shift
    shift
) else (
    set "_URL_CLEAN=%GIT_URL%"
    if "!_URL_CLEAN:~-1!"=="/" set "_URL_CLEAN=!_URL_CLEAN:~0,-1!"
    for %%I in ("!_URL_CLEAN!") do set "_RAW_NAME=%%~nxI"
    if /i "!_RAW_NAME:~-4!"==".git" (
        set "PROJ_NAME=!_RAW_NAME:~0,-4!"
    ) else (
        set "PROJ_NAME=!_RAW_NAME!"
    )
    shift
    shift
)
if "%PROJ_NAME%"=="" (
    echo [pi-ws] Error: Could not determine target folder name from URL. Specify [project-name].
    exit /b 1
)
set "TARGET_DIR=%PROJECTS_DIR%\%PROJ_NAME%"
if exist "%TARGET_DIR%" (
    echo [pi-ws] Target directory already exists: %TARGET_DIR%
    exit /b 1
)
if not exist "%PROJECTS_DIR%" mkdir "%PROJECTS_DIR%"
echo [pi-ws] Cloning %GIT_URL% -^> %TARGET_DIR%
git clone "%GIT_URL%" "%TARGET_DIR%"
if errorlevel 1 exit /b %errorlevel%

call :collect_args %1 %2 %3 %4 %5 %6 %7 %8 %9
cd /d "%TARGET_DIR%"
echo [pi-ws] Launching Pi in cloned repo: %TARGET_DIR%
pi%EXTRA_ARGS%
exit /b %errorlevel%

:cmd_list
echo Pi_workspace zones (%WS_ROOT%):
echo   [root]     %WS_ROOT%
echo   [daily]    %DAILY_DIR%
echo   [infra]    %INFRA_DIR%
echo.
echo Projects (%PROJECTS_DIR%):
set "_PROJ_COUNT=0"
if exist "%PROJECTS_DIR%" (
    for /d %%D in ("%PROJECTS_DIR%\*") do (
        if /i not "%%~nxD"=="_template" (
            echo   - %%~nxD
            set /a _PROJ_COUNT+=1
        )
    )
)
if "!_PROJ_COUNT!"=="0" echo   (none yet - run "pi-ws new <name>" or "pi-ws clone <url>")
exit /b 0

:cmd_check
pushd "%INFRA_DIR%"
echo [1/3] Checking local proxy bridge and HTTPS reachability...
call "%INFRA_DIR%\uv-local.cmd" run --locked python "%INFRA_DIR%\proxy-check.py"
if errorlevel 1 (
    popd
    exit /b %errorlevel%
)
echo.
echo [2/3] Running _infra smoke test...
call "%INFRA_DIR%\uv-local.cmd" run --locked python "%INFRA_DIR%\smoke.py"
if errorlevel 1 (
    popd
    exit /b %errorlevel%
)
echo.
echo [3/3] Running _infra pytest suite...
call "%INFRA_DIR%\uv-local.cmd" run --locked pytest -c "%INFRA_DIR%\pyproject.toml" "%INFRA_DIR%\tests"
set "_CHECK_ERR=%errorlevel%"
popd
if not "%_CHECK_ERR%"=="0" exit /b %_CHECK_ERR%
echo.
echo [pi-ws] ALL CHECKS PASSED
exit /b 0

:cmd_help
echo Pi_workspace Launcher (pi-ws)
echo.
echo Usage:
echo   pi-ws                                  Open interactive menu (workspaces ^& recent sessions)
echo   pi-ws root [pi-args...]                Launch Pi in workspace root (infra / meta)
echo   pi-ws daily [pi-args...]               Launch Pi in Daily\ (daily chats ^& scratch)
echo   pi-ws new ^<name^> [pi-args...]          Create projects\^<name^> from template and launch Pi
echo   pi-ws open ^<name^> [pi-args...]         Open existing projects\^<name^> in Pi
echo   pi-ws clone ^<url^> [name] [pi-args...]  Git clone into projects\ (via proxy) and launch Pi
echo   pi-ws list                             List workspace zones and projects
echo   pi-ws check                            Run _infra proxy-check, smoke test, and pytest
echo   pi-ws help                             Show this help message
exit /b 0

:cmd_help_err
call :cmd_help
exit /b 1

:collect_args
set "EXTRA_ARGS="
:collect_loop
if "%~1"=="" exit /b 0
set "EXTRA_ARGS=!EXTRA_ARGS! %1"
shift
goto :collect_loop
