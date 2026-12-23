# AI 自举与跨平台适配指南（Windows / Ubuntu）

当你在**一台新电脑（尤其是 Ubuntu / Linux）**上克隆了本仓库后，可以直接打开 Pi，把本文件交给 AI，让 AI 按以下清单完成本地搭建或跨平台适配。

---

## 1. 仓库定位与单一真源

- 本仓库是 Pi Coding Agent 的个人工作流基建仓库（dotfiles + 规范 + 底座 + 全局 Skills / Prompts）。
- **单一真源（Single Source of Truth）**：
  - `agent-kit/skills/` → 通过软链接/目录联接映射到 Pi 全局 `skills/` 目录
  - `agent-kit/prompts/` → 通过软链接/目录联接映射到 Pi 全局 `prompts/` 目录
  - `agent-kit/settings.template.json` → 脱敏配置模板（合并到本机 `settings.json`，**严禁**把本机 `auth.json`、`models.json`、`sessions/` 提交进本仓库）
  - `_infra/` → 共享 Python/uv 底座、代理检测、测试套件以及跨平台核心菜单 `pi-ws-menu.mjs`
  - `projects/_template/` → 新建独立项目的脚手架模板（`projects/*` 中各业务项目独立管理 Git，被本仓库 `.gitignore` 忽略）

---

## 2. 跨平台维护约定（不要长期分叉 `win` / `ubuntu` 分支）

- **单主分支策略**：所有通用资产（`agent-kit/skills`、`agent-kit/prompts`、`AGENTS.md`、`_infra/pi-ws-menu.mjs`、`projects/_template`）统一维护在 `main` 分支。
- **在 Ubuntu 首次适配时**：
  1. 从 `main` 切出一个短期特性分支，例如：`git checkout -b feat/ubuntu-support`。
  2. 完成下面第 3 节的 Linux 适配并全部验收通过。
  3. 合并回 `main`（`git merge` 或提 PR）并推送，使 Windows 与 Ubuntu 共享同一套最新工作流。

---

## 3. Ubuntu / Linux 适配与搭建清单（交给 AI 执行）

请 AI 先检测当前环境（`uname -a`、`$HOME`、Pi 安装路径、Pi agent 配置目录、Node 版本、`uv` 是否已安装、本地代理环境变量），再按序完成：

1. **新增 Linux 启动入口 `pi-ws.sh`（与 `pi-ws.cmd` 并存）**：
   - 基于脚本自身目录（`SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"`）推导 `WS_ROOT`、`INFRA_DIR`、`DAILY_DIR`、`PROJECTS_DIR`，禁止硬编码绝对路径。
   - 设置共享 `UV_CACHE_DIR` / `UV_PYTHON_INSTALL_DIR`，保持 `UV_PROJECT` / `UV_PROJECT_ENVIRONMENT` 为空。
   - 同步大小写代理变量（`HTTP_PROXY`/`HTTPS_PROXY`/`http_proxy`/`https_proxy`/`NO_PROXY`/`no_proxy`）。
   - 支持与 `pi-ws.cmd` 对齐的子命令：`menu`（默认）、`root`、`daily`、`new`、`open`、`clone`、`list`、`check`、`help`。
   - 赋予可执行权限（`chmod +x pi-ws.sh`）并软链到 `~/.local/bin/pi-ws`（确保 `~/.local/bin` 在 `PATH` 中）。

2. **适配 `_infra/pi-ws-menu.mjs` 的跨平台兼容**：
   - 检查其中所有 Windows 专属逻辑（如 `.cmd` 路径、`where` 命令、`D:\Pi\...` 默认路径、`spawn` 的 `shell: true` 参数、路径分隔符等），按 `process.platform === "win32"` 做分支兼容，确保 Windows 行为不被破坏。

3. **适配 `_infra/` 底座脚本与代理检测**：
   - `_infra/uv-local.sh` 已存在，核对其在 Ubuntu 下能否正常自动下载独立 CPython（`.python-local/`）并完成 `uv sync --locked`。
   - 检查 `_infra/src/pi_workspace/proxy.py`：Linux 下不应依赖 Windows 注册表（无注册表时仅读取环境变量并优雅降级）。
   - 检查 `_infra/tests/test_workflow.py`：若断言依赖 Windows 路径或代理必开，按平台合理适配。

4. **新增 `bootstrap/setup-ubuntu.sh` 并建立全局软链接**：
   - 自动探测本机 Pi agent 目录（常见为 `~/.pi/agent` 或 `$PI_CODING_AGENT_DIR`）。
   - 将 `<PI_AGENT_DIR>/skills` 软链到 `<WS_ROOT>/agent-kit/skills`；`<PI_AGENT_DIR>/prompts` 软链到 `<WS_ROOT>/agent-kit/prompts`（若目标目录已存在且非软链，先提醒备份再合并，绝不直接覆盖）。
   - 将 `agent-kit/settings.template.json` 中的非敏感项（`packages`、`shellCommandPrefix` 替换 `{{WS_ROOT}}` 后）合并进本机 `<PI_AGENT_DIR>/settings.json`，**绝对不要覆盖或修改 `auth.json`、`models.json`、`sessions/`**。

5. **检查文档与 Skill 中的 Windows 路径**：
   - 视需要为 `AGENTS.md` 和 `agent-kit/skills/pi-python-workflow/SKILL.md` 补充 Linux 对应路径示例，保持双平台清晰可读。

---

## 4. 验收标准

搭建/适配完成后，至少运行并确认以下检查全部通过：

```bash
# 1. 底座隔离与测试套件
./_infra/uv-local.sh sync --locked
./_infra/uv-local.sh run --locked python ./_infra/smoke.py
./_infra/uv-local.sh run --locked pytest -c ./_infra/pyproject.toml ./_infra/tests

# 2. 菜单数据输出正常
node ./_infra/pi-ws-menu.mjs --dump-json

# 3. 确认全局 skills/prompts 软链有效，且未跟踪任何敏感文件
git status
```
