# 项目工作区规范

本项目位于 `D:\Pi\Pi_workspace\projects\` 下，自动继承上层 `D:\Pi\Pi_workspace\AGENTS.md`（共享 uv 缓存、共享 CPython 与本地代理桥接）。

## 项目级约定

- **独立版本控制**：本项目独立管理 Git，不受总工作区 Git 影响。
- **独立运行环境**：
  - 若为 Python 项目，使用 `uv init` / `uv sync` / `uv run` 在本项目根目录创建独立的 `.venv/`（自动复用 `_infra\.uv-cache` 与 `_infra\.python-local`，切勿混用 `_infra\.venv`）。
  - 若为其他语言/工具链项目，按本项目自身的构建与测试命令执行。
- **产物目录**：临时输出与交付物默认放在 `outputs/`。

<!-- 可在此补充本项目专属架构说明、启动命令与测试约定 -->
