@echo off
setlocal EnableDelayedExpansion

rem ============================================================================
rem Pi_workspace Windows Bootstrap Script
rem Safely links agent-kit/(skills, prompts) into Pi agent directory,
rem registers a pi-ws.cmd wrapper into PATH (if bin dir provided/detected),
rem and initializes _infra isolated Python environment.
rem Never overwrites auth.json, models.json, or sessions/.
rem ============================================================================

set "WS_ROOT=%~dp0.."
for %%I in ("%WS_ROOT%") do set "WS_ROOT=%%~fI"

if not defined PI_AGENT_DIR (
    if exist "D:\Pi\agent" (
        set "PI_AGENT_DIR=D:\Pi\agent"
    ) else (
        set "PI_AGENT_DIR=%USERPROFILE%\.pi\agent"
    )
)

if not defined PI_BIN_DIR (
    if exist "D:\Pi\npm" (
        set "PI_BIN_DIR=D:\Pi\npm"
    )
)

echo [setup-win] Workspace root : %WS_ROOT%
echo [setup-win] Pi agent dir   : %PI_AGENT_DIR%
if defined PI_BIN_DIR echo [setup-win] Global bin dir : %PI_BIN_DIR%
echo.

if not exist "%PI_AGENT_DIR%" mkdir "%PI_AGENT_DIR%"

call :link_dir "%PI_AGENT_DIR%\skills" "%WS_ROOT%\agent-kit\skills"
if errorlevel 1 exit /b 1

call :link_dir "%PI_AGENT_DIR%\prompts" "%WS_ROOT%\agent-kit\prompts"
if errorlevel 1 exit /b 1

if defined PI_BIN_DIR (
    if not exist "%PI_BIN_DIR%" mkdir "%PI_BIN_DIR%"
    > "%PI_BIN_DIR%\pi-ws.cmd" (
        echo @echo off
        echo call "%WS_ROOT%\pi-ws.cmd" %%*
        echo exit /b %%errorlevel%%
    )
    echo [setup-win] Registered command wrapper: %PI_BIN_DIR%\pi-ws.cmd
) else (
    echo [setup-win] Tip: Set PI_BIN_DIR or add "%WS_ROOT%" to PATH to run `pi-ws` globally.
)

if not exist "%WS_ROOT%\Daily\outputs" mkdir "%WS_ROOT%\Daily\outputs"
if not exist "%WS_ROOT%\Daily\scripts" mkdir "%WS_ROOT%\Daily\scripts"
if not exist "%WS_ROOT%\projects" mkdir "%WS_ROOT%\projects"

echo.
echo [setup-win] Next manual/optional steps:
echo   1. Review "%WS_ROOT%\agent-kit\settings.template.json" and merge non-secret fields
echo      (packages, shellCommandPrefix) into "%PI_AGENT_DIR%\settings.json"
echo      replacing {{WS_ROOT}} with "%WS_ROOT%".
echo   2. Initialize shared Python env:
echo      "%WS_ROOT%\_infra\uv-local.cmd" sync --locked
echo   3. Verify setup:
echo      pi-ws check
exit /b 0

:link_dir
set "LINK_PATH=%~1"
set "TARGET_PATH=%~2"
if exist "%LINK_PATH%" (
    powershell -NoProfile -Command "$item = Get-Item -LiteralPath '%LINK_PATH%' -Force; if ($item.LinkType -eq 'Junction' -or $item.LinkType -eq 'SymbolicLink') { Write-Host '[setup-win] Already linked: %LINK_PATH% ->' $item.Target; exit 0 } else { Write-Host '[setup-win] Existing directory found at %LINK_PATH% (not a link). Please back up/merge manually then re-run.'; exit 2 }"
    if errorlevel 2 exit /b 1
    exit /b 0
)
powershell -NoProfile -Command "New-Item -ItemType Junction -Path '%LINK_PATH%' -Target '%TARGET_PATH%' | Out-Null"
if errorlevel 1 (
    echo [setup-win] Failed to create junction: %LINK_PATH% -^> %TARGET_PATH%
    exit /b 1
)
echo [setup-win] Linked: %LINK_PATH% -^> %TARGET_PATH%
exit /b 0
