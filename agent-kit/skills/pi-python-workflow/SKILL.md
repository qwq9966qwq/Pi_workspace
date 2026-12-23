---
name: pi-python-workflow
description: Run Python scripts, manage uv dependencies, verify isolated virtual environments, and troubleshoot local proxy downloads inside D:\Pi\Pi_workspace (root, Daily, and projects). Use for any Python, uv, package installation, or network download task.
---

# Pi Workspace Python & Proxy Workflow

Follow the **shared cache + per-project isolated `.venv`** architecture across `D:\Pi\Pi_workspace`:

## Shared vs Isolated Resources
- **Shared across all zones** (configured globally via `D:\Pi\agent\settings.json` and `pi-ws.cmd`):
  - `UV_CACHE_DIR = D:\Pi\Pi_workspace\_infra\.uv-cache`
  - `UV_PYTHON_INSTALL_DIR = D:\Pi\Pi_workspace\_infra\.python-local`
  - Local proxy env vars (`HTTP_PROXY`/`HTTPS_PROXY`/`http_proxy`/`https_proxy`/`NO_PROXY`/`no_proxy`, default `http://127.0.0.1:7897`).
- **Never** use global `python`, `pip`, or `D:\anconda\python.exe`, and never write to `D:\DSH_workspace\_uvcache` or `D:\DSH_workspace\_uvpython`.

## Mode 1: Daily tasks & `_infra` scripts (use default `_infra\.venv`)
Use the `_infra` wrapper from `Daily/`, workspace root, or `_infra/`:
- Git Bash (`bash` tool): `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python <script.py>`
- PowerShell / CMD: `D:\Pi\Pi_workspace\_infra\uv-local.cmd run --locked python <script.py>`
- One-off script with temporary third-party package: `uv run --with <pkg> python <script.py>` (automatically reuses `_infra\.uv-cache` and proxy).
- Full infra self-check:
  - `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python D:/Pi/Pi_workspace/_infra/proxy-check.py`
  - `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python D:/Pi/Pi_workspace/_infra/smoke.py`
  - `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked pytest -c D:/Pi/Pi_workspace/_infra/pyproject.toml D:/Pi/Pi_workspace/_infra/tests`

## Mode 2: Standalone projects & cloned repos (`projects/<name>/` or external repos)
- Keep each project's `.venv` strictly inside the project directory (do NOT install project dependencies into `_infra\.venv`).
- Inside the project directory, run plain `uv init`, `uv sync`, `uv add <pkg>`, `uv run ...` — `UV_CACHE_DIR`, `UV_PYTHON_INSTALL_DIR`, and proxy vars are already inherited globally so installs are fast, cached, and isolated.
- For non-Python repositories (Node, C++, MATLAB, Rust), use the repository's native toolchain.

## Proxy troubleshooting
- If a download, `uv sync`, or `git clone` fails, run:
  `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python D:/Pi/Pi_workspace/_infra/proxy-check.py`
- Verify TCP reachability of `127.0.0.1:7897` and HTTPS HEAD access to PyPI and GitHub.
