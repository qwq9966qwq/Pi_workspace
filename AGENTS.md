# Pi_workspace 总工作区规范

本目录 (`D:\Pi\Pi_workspace`) 是 Pi Coding Agent 的总工作区。Pi 会自动将本文件向上继承到 `Daily/` 及 `projects/` 下的每一个项目目录。

## 1. 目录分工与会话分类

- **`D:\Pi\Pi_workspace\`（根目录）**：总控配置与基建维护（`AGENTS.md`、`README.md`、`pi-ws.cmd`、`_infra/`、`agent-kit/`、`bootstrap/`）。
- **`agent-kit\`（全局 Pi 资产单一真源）**：集中版本化自定义 `skills/`、`prompts/` 与脱敏 `settings.template.json`，通过目录联接/软链接映射到 Pi 全局配置目录（如 `D:\Pi\agent\`）；**严禁**存放 `auth.json`、`models.json`、`sessions/` 等敏感或运行态数据。
- **`bootstrap\`（换机搭建与跨平台自举）**：存放一键初始化脚本（如 `setup-win.cmd`）与给新机器上 AI 的适配指南 `AI_BOOTSTRAP.md`（在 Ubuntu 等新系统适配时，按指南切短期分支测通后合并回 `main`）。
- **`Daily\`（日常会话区）**：日常问答、临时脚本、查资料、一次性小任务；在该目录启动 Pi（`pi-ws daily`）时，会话自动归入 `Daily` 独立会话池。
- **`projects\<项目名>\`（独立项目区）**：正式或持续推进的独立项目、或 `git clone` 下来的外部仓库；每个项目拥有独立目录、独立 Git 仓库、独立 `.venv` 与独立 Pi 会话池（`pi-ws new <名>` / `pi-ws clone <url>` / `pi-ws open <名>`）。
- **`_infra\`（公共底座）**：统一存放共享 CPython（`.python-local/`）、共享 uv 包缓存（`.uv-cache/`）、日常默认虚拟环境（`.venv/`）以及代理/环境自检脚本。

## 2. Python 与 uv 隔离规范（共享缓存 + 隔离虚拟环境）

- **禁止**直接调用全局 `python`、`pip` 或 `D:\anconda\python.exe`，也不要写入 `D:\DSH_workspace` 的缓存。
- **共享层（全局生效）**：`D:\Pi\agent\settings.json` 与 `pi-ws.cmd` 已自动将 `UV_CACHE_DIR` 与 `UV_PYTHON_INSTALL_DIR` 指向 `_infra\.uv-cache` 与 `_infra\.python-local`，所有日常与项目自动复用缓存与解释器。
- **在 `Daily\` 或根目录跑通用脚本 / 底座检查**：通过 `_infra` 入口使用公共 `.venv`：
  - Git Bash：`D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python <脚本.py>`
  - PowerShell / CMD：`D:\Pi\Pi_workspace\_infra\uv-local.cmd run --locked python <脚本.py>`
  - 底座体检：`pi-ws check` 或 `./_infra/uv-local.sh run --locked pytest -c _infra/pyproject.toml _infra/tests`
- **在独立项目（`projects\<项目名>\`）中**：**不要**把依赖装进 `_infra\.venv`，直接使用项目自带的 `pyproject.toml` / `uv sync` / `uv run` 在**项目目录内创建独立的 `.venv`**（uv 会自动复用 `_infra` 共享缓存与解释器）。非 Python 项目按其自身工具链（`npm`、`cmake`、`matlab` 等）运行即可。

## 3. 本地代理桥接规范

- 本机默认使用系统代理 `http://127.0.0.1:7897`（Clash Verge），`pi-ws.cmd`、`_infra/uv-local.*` 及全局 `D:\Pi\agent\settings.json` 会自动同步大小写代理变量（`HTTP_PROXY`、`HTTPS_PROXY`、`http_proxy`、`https_proxy`、`NO_PROXY`、`no_proxy`），未继承环境变量时自动回退读取 Windows 注册表系统代理。
- 遇到下载、克隆或装包异常时，优先运行 `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python D:/Pi/Pi_workspace/_infra/proxy-check.py` 诊断代理端口与 HTTPS 连通性。
- 不要随意写入全局 `no-proxy = ["*"]` 绕过代理；如代理暂时关闭，明确向用户说明。

## 4. 协作与交付约定

- 克隆开源仓库后如需添加本地私有笔记/规则，优先写入该仓库的 `.git/info/exclude`，避免污染上游仓库的 `git status`。
- 交付文件时始终给出实际文件路径，不覆盖用户已有重要文件。
- 执行测试、网络探测或外部命令时始终设置合理的超时时间（`timeout`），超时即终止，避免陷入阻塞或大目录扫描。
- 新开主题会话时建议顺手使用 `/name <主题名>` 命名，方便在 `/resume` 中快速检索。
